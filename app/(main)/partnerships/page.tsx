import { redirect } from "next/navigation"
import { Handshake } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { PartnershipRequestForm } from "@/components/portal/PartnershipRequestForm"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { StatusBadge } from "@/components/ui/status-badge"
import { listEmployerPartnerships } from "@/lib/campus/partnership"

const STATUS_NOTE = {
  active: "You can post jobs to this campus.",
  pending: "The career office is reviewing your request.",
  declined: "The career office declined this request. You can ask again.",
  disconnected: "The career office ended this partnership. You can ask again.",
} as const

export default async function PartnershipsPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/partnerships")

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "recruiter") redirect("/discover")

  const rows = await listEmployerPartnerships(user.id).catch(() => null)

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <DashboardPageHeader
        title="Campus partnerships"
        description="Partner schools approve your jobs and share them with their students. A pending request does not unlock student records."
      />
      {!rows ? (
        <DashboardEmptyState
          icon={Handshake}
          title="Partnerships aren’t available yet"
          description="You can still post jobs to the open network. Campus-only listings unlock after a campus accepts you."
          primaryAction={{ href: "/jobs/new", label: "Post a job" }}
        />
      ) : (
        <>
          {!rows.length ? (
            <DashboardEmptyState
              icon={Handshake}
              title="No campus requests yet"
              description="Ask a career office to list you as a partner. Until then, students on the open network can still see your public jobs."
            />
          ) : (
            <ul className="space-y-2">
              {rows.map((row) => (
                <li key={row.university} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
                  <div>
                    <p className="font-medium">{row.university}</p>
                    <p className="text-sm text-muted-foreground">{STATUS_NOTE[row.status]}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge value={row.status} />
                    {row.status === "active" && row.tier ? <StatusBadge value={row.tier} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <PartnershipRequestForm />
        </>
      )}
    </div>
  )
}
