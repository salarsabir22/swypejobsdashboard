import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, BarChart3 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { loadRecruiterJobStats } from "@/lib/jobs/recruiter-stats"
import { PIPELINE_LABEL, PIPELINE_STATUSES } from "@/lib/match/fit"
import { viewToApplyPct } from "@/lib/jobs/insights"
import { pkDayBounds } from "@/lib/datetime"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { WeeklyApplicants, type WeekCount } from "@/components/jobs/WeeklyApplicants"
import { InsightsJobPicker } from "@/components/jobs/InsightsJobPicker"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-3">
      <p className="w-28 shrink-0 text-[0.8125rem] text-sj-ink-2 sm:w-36">{label}</p>
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-sj-stone">
        <div
          className="h-full rounded-full bg-sj-violet"
          style={{ width: `${Math.min(100, Math.round((value / Math.max(max, 1)) * 100))}%` }}
        />
      </div>
      <p className="w-10 text-right font-heading text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  )
}

const WEEK_MS = 7 * 86_400_000
const WEEKS = 8

/** Applications in each of the last eight 7-day blocks, ending today (Pakistan time). */
function countByWeek(dates: string[]): WeekCount[] {
  const end = pkDayBounds().end.getTime() + 1
  return Array.from({ length: WEEKS }, (_, i) => {
    const to = end - (WEEKS - 1 - i) * WEEK_MS
    const from = to - WEEK_MS
    return {
      start: new Date(from).toISOString(),
      end: new Date(to - 1).toISOString(),
      count: dates.filter((d) => {
        const t = new Date(d).getTime()
        return t >= from && t < to
      }).length,
    }
  })
}

/** Employer Insights: the hiring funnel, where candidates sit in the pipeline, and how each role converts. */
export default async function JobInsightsPage({ searchParams }: { searchParams: Promise<{ job?: string | string[] }> }) {
  const { job: jobParam } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login?next=/jobs/insights")

  const [{ data: profile }, { data: rawJobs }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    supabase
      .from("jobs")
      .select("id, title, is_active, closed_at, deleted_at, created_at")
      .eq("recruiter_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ])
  if (profile?.role !== "recruiter") redirect("/discover")

  const jobs = (rawJobs || []).filter((j) => !j.deleted_at)
  // One job, or all of them. Only the recruiter's own jobs are in the list, so an unknown id shows everything.
  const picked = jobs.find((j) => j.id === jobParam) ?? null
  const scope = picked ? [picked] : jobs
  const jobIds = scope.map((j) => j.id)
  const [{ perJob, stages, totals }, viewsRes, applyRes] = await Promise.all([
    loadRecruiterJobStats(supabase, user.id, jobIds),
    jobIds.length
      ? supabase.from("job_views").select("id", { count: "exact", head: true }).in("job_id", jobIds)
      : Promise.resolve({ count: 0, error: null }),
    jobIds.length
      ? supabase
          .from("job_swipes")
          .select("job_id, student_id, created_at")
          .in("job_id", jobIds)
          .eq("direction", "right")
          .order("created_at", { ascending: false })
          .limit(4000)
      : Promise.resolve({ data: [] as { job_id: string; student_id: string; created_at: string }[], error: null }),
  ])
  const views = viewsRes.error ? null : viewsRes.count ?? 0
  const viewRate = views === null ? null : viewToApplyPct(views, totals.applications)
  const applyRows = (applyRes.data || []) as { job_id: string; student_id: string; created_at: string }[]
  const weeks = countByWeek(applyRows.map((row) => row.created_at))

  const applicantIds = [...new Set(applyRows.map((row) => row.student_id))].slice(0, 400)
  const schoolRows = (
    await Promise.all(
      Array.from({ length: Math.ceil(applicantIds.length / 100) }, (_, i) =>
        supabase
          .from("student_profiles")
          .select("id, university")
          .in("id", applicantIds.slice(i * 100, i * 100 + 100))
      )
    )
  ).flatMap((res) => (res.data || []) as { id: string; university: string | null }[])
  const bySchool = new Map<string, number>()
  for (const row of schoolRows) {
    const school = row.university?.trim() || "School not set"
    bySchool.set(school, (bySchool.get(school) || 0) + 1)
  }
  const allSchools = [...bySchool.entries()].sort((a, b) => b[1] - a[1])
  const schools = allSchools.slice(0, 6)
  const otherSchools = allSchools.slice(6).reduce((sum, [, count]) => sum + count, 0)
  if (otherSchools) schools.push(["Other schools", otherSchools])
  const schoolMax = Math.max(1, ...schools.map(([, count]) => count))

  const activeJobs = jobs.filter((j) => j.is_active && !j.closed_at).length
  // Funnel and rates count applicants only, so each step is a subset of the one before.
  const matchRate = totals.applications ? Math.round((totals.matchedApplicants / totals.applications) * 100) : null
  // Some people apply from Discover without opening the listing, so views can be the smaller number.
  const funnelMax = Math.max(views ?? 0, totals.applications, 1)
  const stageList = PIPELINE_STATUSES.filter((s) => s !== "passed")
  const stageMax = Math.max(1, ...stageList.map((s) => stages[s] || 0))

  const rows = scope
    .map((job) => ({ job, stats: perJob[job.id] || { applications: 0, matches: 0, views: 0, reviewedApplicants: 0, matchedApplicants: 0 } }))
    .sort((a, b) => b.stats.applications - a.stats.applications)

  return (
    <div className="space-y-6">
      <Link
        href="/jobs"
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sj-muted hover:text-sj-ink sm:min-h-0"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Jobs
      </Link>
      <DashboardPageHeader
        title={picked ? `Insights · ${picked.title}` : "Insights"}
        description={
          picked
            ? "How this job is doing and where applicants come from. All time."
            : "How your jobs are doing and where applicants come from. All time."
        }
        action={
          jobs.length > 1 ? (
            <InsightsJobPicker jobs={jobs.map((j) => ({ id: j.id, title: j.title }))} current={picked?.id ?? "all"} />
          ) : null
        }
      />

      {!jobs.length ? (
        <DashboardEmptyState
          icon={BarChart3}
          title="No numbers yet"
          description="Post a job and its applications, matches and pipeline show up here."
          primaryAction={{ href: "/jobs/new", label: "Post a job" }}
        />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            {[
              views === null
                ? { label: "Open jobs", value: activeJobs, note: `${jobs.length} posted in total` }
                : { label: "Views", value: views, note: picked ? "People who opened the job" : `Across ${jobs.length} job${jobs.length === 1 ? "" : "s"}, ${activeJobs} open` },
              {
                label: "Applied",
                value: totals.applications,
                note: viewRate === null ? null : `${viewRate}% of views`,
              },
              {
                label: "Reviewed",
                value: totals.reviewedApplicants,
                note:
                  totals.applications > totals.reviewedApplicants
                    ? `${totals.applications - totals.reviewedApplicants} still waiting`
                    : totals.applications
                      ? "All reviewed"
                      : null,
              },
              {
                label: "In chat",
                value: totals.matchedApplicants,
                note: matchRate !== null ? `${matchRate}% of applicants` : null,
              },
            ].map((stat) => (
              <div key={stat.label} className="flex flex-col gap-1 rounded-2xl border border-sj-line bg-white p-4 sm:p-5">
                <dt className="text-[0.8125rem] text-sj-muted">{stat.label}</dt>
                <dd className="font-display text-[1.75rem] font-bold leading-none tracking-[-0.02em] tabular-nums text-sj-ink">
                  {stat.value}
                </dd>
                {stat.note ? <dd className="text-xs text-sj-muted">{stat.note}</dd> : null}
              </div>
            ))}
          </dl>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">Applicants per week</CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <WeeklyApplicants weeks={weeks} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">From view to chat</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {views === null ? null : <Bar label="Viewed" value={views} max={funnelMax} />}
                <Bar label="Applied" value={totals.applications} max={funnelMax} />
                <Bar label="Reviewed" value={totals.reviewedApplicants} max={funnelMax} />
                <Bar label="In chat" value={totals.matchedApplicants} max={funnelMax} />
                {totals.matches > totals.matchedApplicants ? (
                  <p className="pt-1 text-xs text-muted-foreground">
                    Plus {totals.matches - totals.matchedApplicants} people you reached out to who didn’t apply.
                  </p>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-baseline justify-between gap-4 space-y-0 pb-4">
                <CardTitle className="text-lg">Pipeline now</CardTitle>
                <Link href={picked ? `/matches?job=${picked.id}` : "/matches"} className="text-sm font-semibold text-sj-ink hover:underline">
                  Open pipeline
                </Link>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {stageList.map((stage) => (
                  <Bar key={stage} label={PIPELINE_LABEL[stage]} value={stages[stage] || 0} max={stageMax} />
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">Where applicants come from</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {schools.length ? (
                  <>
                    {schools.map(([school, count]) => (
                      <Bar key={school} label={school} value={count} max={schoolMax} />
                    ))}
                    {applyRows.length > applicantIds.length && applicantIds.length === 400 ? (
                      <p className="text-xs text-sj-muted">Based on the latest 400 applicants.</p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-sj-muted">Schools show up here once people apply.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-sj-line bg-white">
            <Table className="min-w-[40rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[40%]">Job</TableHead>
                  <TableHead className="text-right">Applied</TableHead>
                  <TableHead className="text-right">Reviewed</TableHead>
                  <TableHead className="text-right">In chat</TableHead>
                  <TableHead className="text-right">Applied to chat</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ job, stats }) => (
                  <TableRow key={job.id}>
                    <TableCell className="py-3.5">
                      <Link href={`/jobs/${job.id}`} className="font-semibold text-sj-ink hover:underline">
                        {job.title}
                      </Link>
                      {!job.is_active || job.closed_at ? (
                        <span className="ml-2 text-xs text-sj-muted">{job.closed_at ? "Closed" : "Paused"}</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{stats.applications}</TableCell>
                    <TableCell className="text-right tabular-nums">{stats.reviewedApplicants}</TableCell>
                    <TableCell className="text-right tabular-nums">{stats.matchedApplicants}</TableCell>
                    <TableCell className="text-right tabular-nums text-sj-ink-2">
                      {stats.applications ? `${Math.round((stats.matchedApplicants / stats.applications) * 100)}%` : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  )
}
