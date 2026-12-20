import Link from "next/link"
import { redirect } from "next/navigation"
import { BarChart3 } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { loadRecruiterJobStats } from "@/lib/jobs/recruiter-stats"
import { PIPELINE_LABEL, PIPELINE_STATUSES } from "@/lib/match/fit"
import { DiscoverHeader, DiscoverStatStrip } from "@/components/discover"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="flex items-center gap-3">
      <p className="w-28 shrink-0 font-body text-xs text-muted-foreground sm:w-40">{label}</p>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sj-lav">
        <div
          className="h-full rounded-full bg-sj-violet"
          style={{ width: `${Math.min(100, Math.round((value / Math.max(max, 1)) * 100))}%` }}
        />
      </div>
      <p className="w-10 text-right font-heading text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  )
}

/** Employer Insights: the hiring funnel, where candidates sit in the pipeline, and how each role converts. */
export default async function JobInsightsPage() {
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
  const { perJob, stages, totals } = await loadRecruiterJobStats(
    supabase,
    user.id,
    jobs.map((j) => j.id)
  )
  const activeJobs = jobs.filter((j) => j.is_active && !j.closed_at).length
  // Funnel and rates count applicants only, so each step is a subset of the one before.
  const matchRate = totals.applications ? Math.round((totals.matchedApplicants / totals.applications) * 100) : null
  const funnelMax = Math.max(totals.applications, 1)
  const stageList = PIPELINE_STATUSES.filter((s) => s !== "passed")
  const stageMax = Math.max(1, ...stageList.map((s) => stages[s] || 0))

  const rows = jobs
    .map((job) => ({ job, stats: perJob[job.id] || { applications: 0, matches: 0, views: 0 } }))
    .sort((a, b) => b.stats.applications - a.stats.applications)

  return (
    <div className="space-y-10">
      <DiscoverHeader
        title="Insights"
        description="How your roles are doing: applications in, candidates reviewed, and where people sit in your pipeline."
        action={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/jobs">All jobs</Link>
          </Button>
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
          <DiscoverStatStrip
            columns={4}
            caption="Across all roles, all time"
            items={[
              { label: "Open listings", value: activeJobs },
              { label: "Applications", value: totals.applications },
              { label: "Applicants reviewed", value: totals.reviewedApplicants },
              {
                label: "Applicants in chat",
                value: totals.matchedApplicants,
                sub: matchRate != null ? `${matchRate}% of applications` : undefined,
              },
            ]}
          />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-4">
                <CardTitle className="text-lg">Funnel</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                <Bar label="Applications received" value={totals.applications} max={funnelMax} />
                <Bar label="Applicants reviewed" value={totals.reviewedApplicants} max={funnelMax} />
                <Bar label="Applicants in chat" value={totals.matchedApplicants} max={funnelMax} />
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
                <Link href="/matches" className="font-body text-xs font-semibold text-sj-ink hover:underline">
                  Open pipeline
                </Link>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {stageList.map((stage) => (
                  <Bar key={stage} label={PIPELINE_LABEL[stage]} value={stages[stage] || 0} max={stageMax} />
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="overflow-x-auto rounded-[14px] border border-sj-line bg-white">
            <Table className="min-w-[40rem]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-[40%]">Role</TableHead>
                  <TableHead className="text-right">Applications</TableHead>
                  <TableHead className="text-right">Reviewed</TableHead>
                  <TableHead className="text-right">In chat</TableHead>
                  <TableHead className="text-right">Match rate</TableHead>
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
