import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import { RecruiterMatchesView } from "./RecruiterMatchesView"
import { StudentMatchesView } from "./StudentMatchesView"
import { isApplicationStageFilter } from "@/lib/match/application-stage"
import { withTimeout } from "@/lib/async"

export default async function MatchesPage({ searchParams }: { searchParams: Promise<{ job?: string | string[]; stage?: string | string[] }> }) {
  const { job, stage } = await searchParams
  const supabase = await createClient()
  const controller = new AbortController()
  const { data: { user }, error: authError } = await withTimeout(
    supabase.auth.getUser(),
    15_000,
    "Sign-in verification timed out. Please try again."
  )
  if (authError) throw new Error(`Could not verify your session: ${authError.message}`)
  if (!user) redirect("/login?next=/matches")

  const profileQuery = supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .abortSignal(controller.signal)
    .single()
  type ProfileQueryResult = Awaited<typeof profileQuery>
  const { data: profile, error: profileError } = await withTimeout<ProfileQueryResult>(
    profileQuery,
    15_000,
    "Loading your account timed out. Please try again.",
    () => controller.abort()
  )
  if (profileError) throw new Error(`Could not load your account: ${profileError.message}`)

  if (profile?.role === "recruiter") return <RecruiterMatchesView userId={user.id} initialJobId={typeof job === "string" ? job : undefined} />
  return <StudentMatchesView userId={user.id} initialStage={isApplicationStageFilter(stage) ? stage : null} />
}
