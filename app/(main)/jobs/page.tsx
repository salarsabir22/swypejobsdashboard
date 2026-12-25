import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { redirect } from "next/navigation"
import Link from "next/link"
import { FilterPills } from "@/components/dashboard/FilterPills"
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
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { UpgradeBanner } from "@/components/plans/UpgradeBanner"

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
  searchParams: Promise<{ tab?: string; show?: string }>
}) {
  const { tab, show: showParam } = await searchParams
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
    ? await createAdminClient().from("campus_job_reviews").select("job_id, status, reason, university").in("job_id", jobIds)
    : { data: [] as { job_id: string; status: string; reason: string | null; university: string }[] }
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
    if (r?.held) return { label: "Held or declined", tone: "warning" as const }
    return { label: "Waiting for review", tone: "outline" as const }
  }

  // A new job from an unverified company is saved switched off, the same as a paused one.
  const groupOf = (job: (typeof jobs)[number]) => (job.closed_at ? "closed" : job.is_active ? "open" : "paused")
  const groups = [
    { id: "open", label: "Open" },
    { id: "paused", label: "Paused and drafts" },
    { id: "closed", label: "Closed" },
  ].map((group) => ({ ...group, count: jobs.filter((job) => groupOf(job) === group.id).length, href: `/jobs?show=${group.id}` }))
  // Without a choice, open on the first group that has something in it.
  const show = groups.find((group) => group.id === showParam)?.id ?? groups.find((group) => group.count)?.id ?? "open"
  const shownJobs = jobs.filter((job) => groupOf(job) === show)
  const heldJobs = jobs
    .filter((job) => !job.closed_at)
    .flatMap((job) =>
      (reviewRows || [])
        .filter((r) => r.job_id === job.id && r.status !== "approved" && r.status !== "pending")
        .map((r) => ({ job, university: r.university, reason: r.reason, declined: r.status === "rejected" }))
    )

  const [stats, planUsage] = await Promise.all([
    loadRecruiterJobStats(supabase, user.id, jobIds),
    loadCompanyPlanUsage(createAdminClient(), user.id).catch(() => null),
  ])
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

      {planUsage?.plan === "free" ? <UpgradeBanner id="jobs" /> : null}

      {!isApproved ? (
        <Card className="border-sj-amber/30 bg-sj-amber-bg">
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

      {heldJobs.length ? (
        <section aria-label="Jobs that need changes" className="divide-y divide-sj-amber/30 rounded-2xl border border-sj-amber/30 bg-sj-amber-bg">
          {heldJobs.slice(0, 5).map(({ job, university, reason, declined }) => (
            <div key={`${job.id}-${university}`} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-w-0 text-sm text-sj-ink-2">
                <span className="font-semibold text-sj-ink">
                  {university} {declined ? "declined" : "held"} “{job.title}”.
                </span>{" "}
                {reason ? `Reason from the career center: ${reason}` : "The career center did not give a reason."}
              </p>
              <Button asChild variant="outline" className="h-11 self-start sm:h-9">
                <Link href={`/jobs/${job.id}/edit`} aria-label={`Edit ${job.title}`}>
                  Edit job
                </Link>
              </Button>
            </div>
          ))}
          <p className="px-5 py-3 text-[0.8125rem] text-sj-ink-2">
            {heldJobs.length > 5 ? `And ${heldJobs.length - 5} more. ` : ""}A job goes back for review when you change its title,
            description, pay, location, type or audience.
          </p>
        </section>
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
        <section aria-label="Your jobs" className="space-y-4">
          <FilterPills label="Show jobs" items={groups} current={show} />
          {shownJobs.length ? (
            <div className="overflow-x-auto rounded-2xl border border-sj-line bg-white">
              <Table className="min-w-[44rem]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-[34%] min-w-[14rem]">Job</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="whitespace-nowrap text-right">To review</TableHead>
                    <TableHead className="text-right">Matches</TableHead>
                    <TableHead>Closes</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shownJobs.map((job) => {
                    const stats = perJobStats[job.id] || { applications: 0, matches: 0, reviewedApplicants: 0 }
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
                          <Badge variant={status.tone} className="whitespace-nowrap font-semibold">
                            {status.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums">
                          <span className="font-semibold text-sj-ink">{stats.applications - stats.reviewedApplicants}</span>
                          <span className="text-sj-muted"> of {stats.applications}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{stats.matches}</TableCell>
                        <TableCell className="whitespace-nowrap text-sj-ink-2">
                          {job.application_deadline ? formatDate(job.application_deadline) : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {status.tone === "warning" ? (
                              <Button asChild size="sm">
                                <Link href={`/jobs/${job.id}/edit`} aria-label={`Fix ${job.title}`}>
                                  Fix
                                </Link>
                              </Button>
                            ) : (
                              <>
                                <Button asChild size="sm">
                                  <Link href={`/jobs/${job.id}`} aria-label={`Review ${job.title}`}>
                                    Review
                                  </Link>
                                </Button>
                                <Button asChild size="sm" variant="outline">
                                  <Link href="/matches">Pipeline</Link>
                                </Button>
                                <Button asChild size="sm" variant="ghost">
                                  <Link href={`/jobs/${job.id}/edit`} aria-label={`Edit ${job.title}`}>
                                    Edit
                                  </Link>
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="rounded-2xl border border-sj-line bg-white px-5 py-8 text-center text-sm text-sj-ink-2">No jobs here right now.</p>
          )}
          <p className="text-[0.8125rem] text-sj-muted">
            You can pause, close or delete a job from its page. Closed jobs stop showing in Discover.
          </p>
        </section>
      )}
      </div>
    </div>
  )
}
