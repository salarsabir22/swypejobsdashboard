import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { redirect } from "next/navigation"
import Link from "next/link"
import { DiscoverHeader, DiscoverStatStrip } from "@/components/discover"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate } from "@/lib/utils"
import { formatSalary } from "@/lib/jobs/salary"
import { ShareButton } from "@/components/share/ShareButton"
import type { Job } from "@/types"
import { loadRecruiterJobStats } from "@/lib/jobs/recruiter-stats"

function formatJobType(raw: string) {
  const s = raw.replace(/_/g, " ")
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** "landhi" → "Landhi"; leaves "PECHS" and "Karachi" alone. */
function titleCase(value: string) {
  return value.replace(/\b([a-z])([a-z]*)/g, (_, a: string, b: string) => a.toUpperCase() + b)
}

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const { tab } = await searchParams
  if (tab === "pipeline") redirect("/matches")
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const [{ data: profile }, { data: recruiterProfile }, { data: allJobs }] = await Promise.all([
    supabase.from("profiles").select("role").eq("id", user.id).single(),
    supabase.from("recruiter_profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("jobs")
      .select("*")
      .eq("recruiter_id", user.id)
      .order("created_at", { ascending: false })
      .limit(80),
  ])
  if (profile?.role !== "recruiter") redirect("/discover")

  // Deleted jobs disappear from the employer's list too.
  const jobs = ((allJobs || []) as Array<Job & { deleted_at?: string | null; closed_at?: string | null }>).filter((j) => !j.deleted_at)
  const jobIds = jobs.map((j: Job) => j.id)
  const { data: reviewRows } = jobIds.length
    ? await createAdminClient().from("campus_job_reviews").select("job_id, status").in("job_id", jobIds)
    : { data: [] as { job_id: string; status: string }[] }
  const reviewSummary = new Map<string, { approved: number; pending: number; held: number }>()
  for (const r of reviewRows || []) {
    const row = reviewSummary.get(r.job_id) || { approved: 0, pending: 0, held: 0 }
    if (r.status === "approved") row.approved++
    else if (r.status === "pending") row.pending++
    else row.held++
    reviewSummary.set(r.job_id, row)
  }
  const statusOf = (job: Job & { closed_at?: string | null; moderation_status?: string | null }) => {
    if (job.closed_at) return { label: "Closed", tone: "outline" as const }
    if (!job.is_active) return { label: "Paused", tone: "outline" as const }
    const r = reviewSummary.get(job.id)
    if (job.moderation_status === "approved" || r?.approved) return { label: r?.held ? "Live · held at a campus" : "Live", tone: "success" as const }
    if (r?.held) return { label: "Held or declined by career office", tone: "outline" as const }
    return { label: "Waiting for review", tone: "outline" as const }
  }

  const stats = await loadRecruiterJobStats(supabase, user.id, jobIds)
  const perJobStats = stats.perJob
  const totalApplications = stats.totals.applications
  const totalMatches = stats.totals.matchedApplicants
  const totalCandidatesViewed = stats.totals.reviewedApplicants
  // "Active" means live for students: not paused, closed, or still waiting for review (QA: "6 active" with 4 live).
  const activeJobs = jobs.filter((j) => statusOf(j).tone === "success").length
  const isApproved =
    recruiterProfile && "is_approved" in recruiterProfile
      ? (recruiterProfile as { is_approved?: boolean }).is_approved
      : false

  const overallMatchRate = totalApplications > 0 ? Math.round((totalMatches / totalApplications) * 100) : 0
  const funnelMax = Math.max(totalCandidatesViewed, totalApplications, totalMatches, 1)

  return (
    <div className="space-y-10">
      <DiscoverHeader
        title="Jobs"
        description={`Each job goes live at a campus once its career center approves it · ${activeJobs} live of ${jobs?.length || 0}.`}
        action={
          <div className="flex w-full flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/matches">Pipeline</Link>
            </Button>
            <ShareButton path={`/company/${user.id}`} title="Company profile" label="Share company" />
            <Button asChild className="rounded-full">
              <Link href="/jobs/new">Post a job</Link>
            </Button>
          </div>
        }
      />

      <div className="space-y-10">

      {!isApproved ? (
        <Card className="border-[#F1DDB0] bg-sj-amber-bg">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-sj-amber">
              Pending admin approval
            </CardTitle>
            <CardDescription className="text-foreground/80">
              You can create and manage jobs now. Candidates won&apos;t see listings until your recruiter account is
              approved.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {(jobs?.length || 0) > 0 ? (
        <>
          <DiscoverStatStrip
            columns={4}
            caption="Across all roles"
            items={[
              { label: "Live listings", value: activeJobs },
              { label: "Applications", value: totalApplications },
              {
                label: "Applicants in chat",
                value: totalMatches,
                sub: totalApplications > 0 ? `${overallMatchRate}% of applications` : undefined,
              },
              { label: "Applicants reviewed", value: totalCandidatesViewed },
            ]}
          />

          {totalApplications > 0 ? (
            <Card>
              <CardHeader className="flex flex-row items-baseline justify-between gap-4 space-y-0 pb-4">
                <CardTitle className="text-lg">
                  Funnel (all roles)
                </CardTitle>
                <Link href="/jobs/insights" className="font-body text-xs font-semibold text-sj-ink hover:underline">
                  All insights
                </Link>
              </CardHeader>
              <CardContent className="space-y-4 pt-0">
                {[
                  { label: "Applications received", value: totalApplications },
                  { label: "Applicants reviewed", value: totalCandidatesViewed },
                  { label: "Applicants in chat", value: totalMatches },
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center gap-3">
                    <p className="w-24 shrink-0 font-body text-xs text-muted-foreground sm:w-36">{label}</p>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-sj-lav">
                      <div
                        className="h-full rounded-full bg-sj-violet transition-all"
                        style={{ width: `${Math.min(100, Math.round((value / funnelMax) * 100))}%` }}
                      />
                    </div>
                    <p className="w-8 text-right font-heading text-sm font-semibold tabular-nums text-foreground">
                      {value}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      {!jobs?.length ? (
        <Card className="border-dashed bg-muted/15 py-12 text-center shadow-none sm:py-14">
          <CardHeader className="space-y-2">
            <CardTitle className="font-heading text-lg">No jobs yet</CardTitle>
            <CardDescription className="mx-auto max-w-md text-base">
              Create a listing to appear in student discovery and start receiving applications.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-8">
            <Button asChild className="rounded-full">
              <Link href="/jobs/new">Post your first job</Link>
            </Button>
            <Card className="mx-auto max-w-md text-left">
              <CardHeader className="pb-2">
                <CardTitle className="font-heading text-xs font-semibold text-muted-foreground">
                  Tips
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <ol className="list-inside list-decimal space-y-2 font-body text-sm leading-relaxed text-muted-foreground">
                  <li>List must-have skills so the right students self-select.</li>
                  <li>Describe impact and learning - not only requirements.</li>
                  <li>Remote-friendly roles reach more qualified applicants.</li>
                  <li>Keep requirements realistic to avoid empty pipelines.</li>
                </ol>
              </CardContent>
            </Card>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-sj-line bg-white">
          <Table className="min-w-[44rem]">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[38%]">Job</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Applications</TableHead>
                <TableHead className="text-right">Matches</TableHead>
                <TableHead>Closes</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(jobs || []).map((job: Job) => {
                const stats = perJobStats[job.id] || { applications: 0, matches: 0, views: 0 }
                const pay = formatSalary({
                  min: job.salary_min,
                  max: job.salary_max,
                  currency: job.salary_currency,
                  note: job.compensation_note,
                })
                const where = job.is_remote
                  ? "Remote"
                  : job.location
                    ? `${(job as Job & { is_hybrid?: boolean }).is_hybrid ? "Hybrid · " : ""}${titleCase(job.location)}`
                    : null
                const meta = [formatJobType(job.job_type), where, pay]
                  .filter(Boolean)
                  .join(" · ")
                const status = statusOf(job)
                return (
                  <TableRow key={job.id}>
                    <TableCell className="py-3.5">
                      <Link href={`/jobs/${job.id}`} className="font-semibold text-sj-ink hover:underline">
                        {job.title}
                      </Link>
                      <p className="mt-0.5 text-[0.8125rem] text-sj-muted">{meta || `Posted ${formatDate(job.created_at)}`}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={status.tone} className="font-semibold">
                        {status.label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{stats.applications}</TableCell>
                    <TableCell className="text-right tabular-nums">{stats.matches}</TableCell>
                    <TableCell className="text-sj-ink-2">
                      {job.application_deadline ? formatDate(job.application_deadline) : "—"}
                    </TableCell>
                    <TableCell>
                      <span className="flex gap-3 text-sm font-semibold">
                        <Link href={`/jobs/${job.id}`} className="text-sj-ink hover:underline">
                          Review
                        </Link>
                        <Link href="/matches" className="text-sj-ink hover:underline">
                          Pipeline
                        </Link>
                        <Link href={`/jobs/${job.id}/edit`} className="text-sj-muted hover:text-sj-ink hover:underline">
                          Edit
                        </Link>
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      </div>
    </div>
  )
}
