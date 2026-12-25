import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { canUseFeature } from "@/lib/plans"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { HiringAssistant } from "@/components/assistant/HiringAssistant"
import { LockedFeature } from "@/components/assistant/LockedFeature"

export const metadata = { title: "AI assistant" }

/** AI hiring assistant, for Pro companies (DEV-70). */
export default async function AssistantPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/assistant")
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") redirect("/dashboard")

  const usage = await loadCompanyPlanUsage(createAdminClient(), user.id).catch(() => null)
  const { data: jobs } = await supabase
    .from("jobs")
    .select("*")
    .eq("recruiter_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <DashboardPageHeader
        title="AI assistant"
        description="Draft job posts, interview questions and messages, or compare the applicants for a job."
      />
      {canUseFeature(usage?.plan, "ai_chatbot") ? (
        <HiringAssistant
          jobs={(jobs || []).filter((job) => !job.deleted_at).map((job) => ({ id: job.id as string, title: (job.title as string) || "Role" }))}
        />
      ) : (
        <LockedFeature />
      )}
    </div>
  )
}
