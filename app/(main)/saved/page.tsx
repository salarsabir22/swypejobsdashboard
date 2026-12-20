import Link from "next/link"
import { Bookmark } from "lucide-react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { formatDate } from "@/lib/utils"
import { SavedJobActions } from "@/components/saved/SavedJobActions"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { StatusBadge } from "@/components/ui/status-badge"

type SavedRow = {
  id: string
  created_at: string
  job_id: string
  jobs:
    | {
        id: string
        title: string
        is_active: boolean | null
        job_type: string | null
        location: string | null
        is_remote: boolean | null
        recruiter_profiles:
          | { company_name?: string | null; logo_url?: string | null }
          | Array<{ company_name?: string | null; logo_url?: string | null }>
          | null
      }
    | Array<{
        id: string
        title: string
        is_active: boolean | null
        job_type: string | null
        location: string | null
        is_remote: boolean | null
        recruiter_profiles:
          | { company_name?: string | null; logo_url?: string | null }
          | Array<{ company_name?: string | null; logo_url?: string | null }>
          | null
      }>
    | null
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] || null : value
}

export default async function SavedJobsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=/saved")

  const [{ data: profile }, savedRes] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase
      .from("job_swipes")
      .select(
        // jobs(*): naming a column this database lacks fails the whole query.
        "id, created_at, job_id, jobs(*, recruiter_profiles(company_name, logo_url))"
      )
      .eq("student_id", user.id)
      .eq("direction", "saved")
      .order("created_at", { ascending: false })
      .limit(200),
  ])
  if (profile?.role !== "student") redirect("/dashboard")

  const { data, error: savedError } = savedRes
  if (savedError) console.error("[saved] could not load saved jobs", savedError.message)
  const saved = (data || []) as SavedRow[]

  // A saved job the student can no longer read (closed, moved off their campus, or its
  // audience changed) comes back with jobs = null. Those used to count in "7 saved" and
  // then render nothing. Load the basics for this student's own saved IDs with the
  // service role, so the list shows them (marked closed). Anything still missing is listed as unavailable, so
  // the list always matches the count (DEV-12).
  const missingIds = saved.filter((r) => !one(r.jobs)).map((r) => r.job_id)
  if (missingIds.length) {
    try {
      const admin = createAdminClient()
      const { data: hidden, error: hiddenError } = await admin
        .from("jobs")
        .select("*, recruiter_profiles(company_name, logo_url)")
        .in("id", missingIds)
      if (hiddenError) throw hiddenError
      const byId = new Map((hidden || []).map((j) => [j.id as string, j]))
      for (const row of saved) {
        if (one(row.jobs)) continue
        const job = byId.get(row.job_id)
        // A job the student can't see any more can't be applied to, so it shows as closed.
        if (job) row.jobs = { ...job, is_active: false } as unknown as SavedRow["jobs"]
      }
    } catch (err) {
      console.error("[saved] could not load hidden saved jobs", err)
    }
  }

  const rows = saved

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <DashboardPageHeader
        title="Saved jobs"
        description={
          rows.length
            ? `Jobs you saved for later. Apply before they close · ${rows.length} saved.`
            : "Bookmark roles while browsing Discover, then come back here to apply."
        }
        action={
          <Button asChild className="rounded-full">
            <Link href="/discover">Discover jobs</Link>
          </Button>
        }
      />

      {savedError ? (
        <DashboardEmptyState
          icon={Bookmark}
          title="Couldn’t load your saved jobs"
          description="They’re still saved. Refresh the page to try again."
          primaryAction={{ href: "/saved", label: "Try again" }}
        />
      ) : !rows.length ? (
        <DashboardEmptyState
          icon={Bookmark}
          title="No saved roles yet"
          description="Tap Save on a role in Discover. It will show up here so you can apply later."
          primaryAction={{ href: "/discover", label: "Open Discover" }}
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const job = one(row.jobs)
            if (!job) {
              return (
                <li key={row.id}>
                  <Card>
                    <CardContent className="space-y-3 p-4 sm:p-5">
                      <h2 className="font-heading text-base font-semibold tracking-tight">This job is no longer available</h2>
                      <p className="text-[12px] text-muted-foreground">Saved {formatDate(row.created_at)}</p>
                      <SavedJobActions
                        swipeId={row.id}
                        jobId={row.job_id}
                        jobTitle="This job"
                        userId={user.id}
                        isActive={false}
                        unavailable
                      />
                    </CardContent>
                  </Card>
                </li>
              )
            }
            const company = one(job.recruiter_profiles)
            const place = job.is_remote ? "Remote" : job.location
            return (
              <li key={row.id}>
                <Card>
                  <CardContent className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap gap-2">
                          {job.job_type ? <StatusBadge value={job.job_type} /> : null}
                          {!job.is_active ? <StatusBadge value="closed" /> : null}
                        </div>
                        <h2 className="font-heading text-base font-semibold tracking-tight">
                          <Link href={`/jobs/${job.id}`} className="hover:underline">
                            {job.title}
                          </Link>
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          {[company?.company_name, place].filter(Boolean).join(" · ") || "Employer"}
                        </p>
                        <p className="text-[12px] text-muted-foreground">Saved {formatDate(row.created_at)}</p>
                      </div>
                      {company?.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={company.logo_url}
                          alt=""
                          className="h-11 w-11 rounded-xl border border-border object-cover"
                        />
                      ) : null}
                    </div>
                    <SavedJobActions
                      swipeId={row.id}
                      jobId={job.id}
                      jobTitle={job.title}
                      userId={user.id}
                      isActive={job.is_active !== false}
                    />
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
