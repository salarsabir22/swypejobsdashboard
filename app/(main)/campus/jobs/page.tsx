import Link from "next/link"
import { Briefcase } from "lucide-react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { withCampusMatch } from "@/lib/campus/directory"
import { humanLabel } from "@/lib/status-label"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { StatusBadge } from "@/components/ui/status-badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { isCampusSuperAdmin } from "@/lib/campus/staff-permissions"
import { canCampus } from "@/lib/campus/rbac"
import { ReferralStatusSelect } from "@/components/campus/ReferralStatusSelect"
import type { ReferralStatus } from "@/lib/campus/referrals"
import { formatPkDate } from "@/lib/datetime"
import { formatSalary } from "@/lib/jobs/salary"
import { deadlinePassed, formatDeadline } from "@/lib/jobs/deadline"

const PAGE_SIZE = 25
// Enough for any one campus; the table pages through them 25 at a time.
const MAX_LISTINGS = 1000

type JobRow = {
  id: string
  title: string
  job_type: string | null
  is_active: boolean | null
  recruiter_profiles: { company_name: string | null } | { company_name: string | null }[] | null
  salary_min?: number | null
  salary_max?: number | null
  salary_currency?: string | null
  compensation_note?: string | null
  application_deadline?: string | null
}
const JOB_FIELDS = "id, title, job_type, is_active, created_at, location, recruiter_profiles(company_name)"

type ListingStatus = "live" | "awaiting_review" | "held" | "rejected" | "archived"
const STATUS_FILTERS: { id: ListingStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "awaiting_review", label: "Waiting for review" },
  { id: "held", label: "On hold" },
  { id: "rejected", label: "Declined" },
  { id: "archived", label: "Archived" },
]

/**
 * One status per listing. Pending and held jobs used to wear a green "Active" badge
 * because only is_active was checked.
 */
function listingStatus(isActive: boolean | null, review: string | undefined, hasCampus: boolean): ListingStatus {
  if (!isActive) return "archived"
  if (review === "rejected") return "rejected"
  if (review === "held") return "held"
  if (review === "approved" || !hasCampus) return "live"
  return "awaiting_review"
}

export default async function CampusJobsPage({ searchParams }: { searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; page?: string; status?: string; q?: string; job?: string }> }) {
  const params = await searchParams
  const { snapshot } = await loadCampusPage(searchParams, "view_actions")
  const university = snapshot.access.university
  const canEdit = isCampusSuperAdmin(snapshot.access)
  const supabase = await createClient()

  const jobQuery = (fields: string) =>
    supabase.from("jobs").select(fields).order("created_at", { ascending: false }).limit(MAX_LISTINGS)
  // Pay and closing date are extras: fall back to the plain list if this database lacks a column.
  const fullJobs = await jobQuery(`${JOB_FIELDS}, salary_min, salary_max, salary_currency, compensation_note, application_deadline`)
  const jobs = (fullJobs.error ? (await jobQuery(JOB_FIELDS)).data : fullJobs.data) as JobRow[] | null
  const { data: reviews } = await supabase.from("campus_job_reviews").select("job_id, university, status")
  // Counts come from this campus's students only, with the service client (RLS hides other
  // people's applications). Applied = applications, not matches (QA DATA-5).
  const admin = createAdminClient()
  const jobIds = (jobs || []).map((job) => job.id)
  let campusStudents: Set<string> | null = null
  if (university) {
    const { data: studentRows } = await withCampusMatch(admin.from("student_profiles").select("id").limit(10000), university)
    campusStudents = new Set(((studentRows || []) as { id: string }[]).map((row) => row.id))
  }
  // Alumni referral leads (QA FEAT-8). Absent until the migration adds the table.
  type ReferralRow = { id: string; company: string; role_title: string; link: string | null; note: string | null; status: ReferralStatus; created_at: string; alumni_id: string }
  let referrals: ReferralRow[] | null = null
  const referrerNames = new Map<string, string>()
  if (university) {
    const res = await withCampusMatch(
      admin.from("alumni_referrals").select("id, company, role_title, link, note, status, created_at, alumni_id").order("created_at", { ascending: false }).limit(50),
      university
    )
    if (!res.error) {
      referrals = (res.data || []) as ReferralRow[]
      const ids = [...new Set(referrals.map((r) => r.alumni_id))]
      if (ids.length) {
        const { data: people } = await admin.from("profiles").select("id, full_name").in("id", ids)
        for (const p of people || []) referrerNames.set(p.id, p.full_name || "Alumnus")
      }
    }
  }
  const canMutate = canCampus(snapshot.access, "mutate")

  const onCampus = (studentId: string) => !campusStudents || campusStudents.has(studentId)
  const [{ data: matchRows }, { data: applyRows }] = jobIds.length
    ? await Promise.all([
        admin.from("matches").select("job_id, student_id, pipeline_status, is_shortlisted").in("job_id", jobIds).limit(5000),
        admin.from("job_swipes").select("job_id, student_id").in("job_id", jobIds).eq("direction", "right").limit(10000),
      ])
    : [{ data: [] }, { data: [] }]
  type MatchLite = { job_id: string; student_id: string; pipeline_status: string | null; is_shortlisted: boolean | null }
  const matches = ((matchRows || []) as MatchLite[]).filter((m) => onCampus(m.student_id))
  const applications = ((applyRows || []) as { job_id: string; student_id: string }[]).filter((a) => onCampus(a.student_id))

  const reviewMap = new Map(
    (reviews || [])
      .filter((row) => !university || row.university === university)
      .map((row) => [row.job_id, row.status as string])
  )
  const byJob = new Map<string, { applied: number; shortlisted: number; interview: number; hired: number }>()
  const bucketFor = (jobId: string) => byJob.get(jobId) || { applied: 0, shortlisted: 0, interview: 0, hired: 0 }
  for (const app of applications) {
    const bucket = bucketFor(app.job_id)
    bucket.applied += 1
    byJob.set(app.job_id, bucket)
  }
  for (const match of matches) {
    const bucket = bucketFor(match.job_id)
    if (match.pipeline_status === "shortlisted" || match.is_shortlisted) bucket.shortlisted += 1
    if (match.pipeline_status === "interview" || match.pipeline_status === "offer") bucket.interview += 1
    if (match.pipeline_status === "hired") bucket.hired += 1
    byJob.set(match.job_id, bucket)
  }

  const allRows = (jobs || []).map((job) => {
    const company = Array.isArray(job.recruiter_profiles) ? job.recruiter_profiles[0] : job.recruiter_profiles
    const pipeline = byJob.get(job.id) || { applied: 0, shortlisted: 0, interview: 0, hired: 0 }
    return {
      id: job.id,
      title: job.title,
      company: company?.company_name || "Employer",
      type: humanLabel(job.job_type, "Role"),
      pay: formatSalary({ min: job.salary_min, max: job.salary_max, currency: job.salary_currency, note: job.compensation_note }),
      closes: formatDeadline(job.application_deadline),
      closed: deadlinePassed(job.application_deadline),
      status: listingStatus(job.is_active, reviewMap.get(job.id), Boolean(university)),
      ...pipeline,
    }
  })
  const statusCounts = new Map<string, number>([["all", allRows.length]])
  for (const row of allRows) statusCounts.set(row.status, (statusCounts.get(row.status) || 0) + 1)

  // Filters: status chips and a title/company search (the list had none).
  const statusFilter = STATUS_FILTERS.some((f) => f.id === params.status) ? (params.status as ListingStatus | "all") : "all"
  const search = (params.q || "").trim().toLowerCase()
  const rows = allRows.filter(
    (row) =>
      (statusFilter === "all" || row.status === statusFilter) &&
      (!search || row.title.toLowerCase().includes(search) || row.company.toLowerCase().includes(search))
  )

  const listedIds = new Set(rows.map((row) => row.id))
  const listedMatches = matches.filter((match) => listedIds.has(match.job_id))
  const stageCounts = [
    {
      label: "Applied",
      value: applications.filter((app) => listedIds.has(app.job_id)).length,
    },
    {
      label: "Shortlisted",
      value: listedMatches.filter((m) => m.pipeline_status === "shortlisted" || m.is_shortlisted).length,
    },
    {
      label: "Interview",
      value: listedMatches.filter((m) => m.pipeline_status === "interview" || m.pipeline_status === "offer").length,
    },
    {
      // A student hired into several roles is still one hire.
      label: "Students hired",
      value: new Set(listedMatches.filter((m) => m.pipeline_status === "hired").map((m) => m.student_id)).size,
    },
  ]

  // Show 25 listings at a time; the stage totals above still cover all of them.
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  // Global search links here with ?job=: open the page that holds that job.
  const jobIndex = params.job ? rows.findIndex((row) => row.id === params.job) : -1
  const requestedPage = jobIndex >= 0 ? Math.floor(jobIndex / PAGE_SIZE) + 1 : Number.parseInt(params.page || "1", 10) || 1
  const page = Math.min(totalPages, Math.max(1, requestedPage))
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const pageHref = (n: number, status: string = statusFilter) => {
    const qs = new URLSearchParams()
    for (const key of ["campus", "range", "from", "to", "q"] as const) {
      if (params[key]) qs.set(key, params[key] as string)
    }
    if (status !== "all") qs.set("status", status)
    if (n > 1) qs.set("page", String(n))
    const q = qs.toString()
    return `/campus/jobs${q ? `?${q}` : ""}#listings`
  }
  const listingActions = (row: (typeof rows)[number], phone = false) => (
    <>
      <Button asChild size="sm" variant="outline" className={phone ? "h-11 flex-1 rounded-full" : "rounded-full"}>
        <Link href={`/campus/jobs/${row.id}/preview`}>Preview</Link>
      </Button>
      {canEdit ? (
        <Button asChild size="sm" variant="outline" className={phone ? "h-11 flex-1 rounded-full" : "rounded-full"}>
          <Link href={`/campus/jobs/${row.id}/edit`}>Edit</Link>
        </Button>
      ) : null}
    </>
  )

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Jobs"
      description={
        canEdit
          ? "Every job and internship, from waiting for review to closed. Preview one as students see it, or edit it."
          : "Every job and internship, from waiting for review to closed. Preview one as students see it."
      }
      actions={
        <Button asChild className="h-11 rounded-full sm:h-10">
          <Link href="/campus/approvals">
            Review pending{statusCounts.get("awaiting_review") ? ` (${statusCounts.get("awaiting_review")})` : ""}
          </Link>
        </Button>
      }
    >
      <div id="listings" className="scroll-mt-24">
      <DashboardPanel
        title="Listings"
        description={rows.length > PAGE_SIZE ? `Showing ${(page - 1) * PAGE_SIZE + 1}–${(page - 1) * PAGE_SIZE + pageRows.length} of ${rows.length}` : undefined}
      >
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <form action="/campus/jobs" method="get" className="flex min-w-[14rem] flex-1 gap-2" role="search">
              {(["campus", "range", "from", "to"] as const).map((key) =>
                params[key] ? <input key={key} type="hidden" name={key} value={params[key] as string} /> : null
              )}
              {statusFilter !== "all" ? <input type="hidden" name="status" value={statusFilter} /> : null}
              <input
                type="search"
                name="q"
                defaultValue={params.q || ""}
                placeholder="Search role or company"
                aria-label="Search listings"
                className="h-11 w-full rounded-full border border-border bg-background px-4 text-sm sm:h-9"
              />
              <Button type="submit" size="sm" variant="outline" className="h-11 rounded-full sm:h-9">
                Search
              </Button>
            </form>
          </div>
          <FilterPills
            label="Filter by status"
            current={statusFilter}
            items={STATUS_FILTERS.map((f) => ({ ...f, count: statusCounts.get(f.id) || 0, href: pageHref(1, f.id) }))}
          />
        </div>
        {!rows.length ? (
          statusFilter !== "all" || search ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No listings match these filters.</p>
          ) :
          <DashboardEmptyState
            icon={Briefcase}
            title="No jobs yet"
            description="When employers post roles for this campus, they appear here with application counts."
          />
        ) : (
          <>
          <ul className="space-y-3 md:hidden">
            {pageRows.map((row) => (
              <li key={row.id} id={`m-${row.id}`} className="rounded-2xl border border-border p-3.5">
                <p className="font-medium leading-snug">{row.title}</p>
                <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
                  {[row.company, row.type, row.pay].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground">
                  <StatusBadge value={row.status} />
                  {row.closes ? <span>{row.closed ? "Closed" : "Closes"} {row.closes}</span> : null}
                </div>
                {/* One line of counts: four boxes of zeros made every card twice as tall. */}
                <p className="mt-2 text-[0.8125rem] tabular-nums text-muted-foreground">
                  {row.applied} applied · {row.shortlisted} shortlisted · {row.interview} interview · {row.hired} hired
                </p>
                <div className="mt-2.5 flex gap-2">{listingActions(row, true)}</div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Job</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Applied</TableHead>
                <TableHead>Shortlisted</TableHead>
                <TableHead>Interview</TableHead>
                <TableHead>Hired</TableHead>
                <TableHead>Closes</TableHead>
                <TableHead className="text-right">Listing</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((row) => (
                <TableRow key={row.id} id={row.id} className={row.id === params.job ? "bg-primary/5" : undefined}>
                  <TableCell>
                    <p className="font-medium">{row.title}</p>
                    <p className="text-muted-foreground">
                      {row.company} · {row.type}
                    </p>
                    {row.pay ? <p className="text-[0.8125rem] text-muted-foreground">{row.pay}</p> : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge value={row.status} className="whitespace-nowrap" />
                  </TableCell>
                  <TableCell>{row.applied}</TableCell>
                  <TableCell>{row.shortlisted}</TableCell>
                  <TableCell>{row.interview}</TableCell>
                  <TableCell>{row.hired}</TableCell>
                  <TableCell className="whitespace-nowrap text-[0.8125rem] text-muted-foreground">
                    {row.closes ? (row.closed ? `Closed ${row.closes}` : row.closes) : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">{listingActions(row)}</div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
          {totalPages > 1 ? (
            <nav aria-label="Listings pages" className="mt-4 flex items-center justify-between gap-3">
              {page > 1 ? (
                <Button asChild size="sm" variant="outline" className="h-11 rounded-full sm:h-9">
                  <Link href={pageHref(page - 1)}>← Newer</Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-[0.8125rem] text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              {page < totalPages ? (
                <Button asChild size="sm" variant="outline" className="h-11 rounded-full sm:h-9">
                  <Link href={pageHref(page + 1)}>Older →</Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
          </>
        )}
      </DashboardPanel>
      </div>
      <DashboardPanel
        title="Where applications stand"
        description={`Totals for the ${rows.length} ${rows.length === 1 ? "role" : "roles"} in the list above${statusFilter !== "all" || search ? " (filtered)" : ""}.`}
      >
        <div className="flex flex-wrap gap-3 text-sm">
          {stageCounts.map((row) => (
            <span key={row.label} className="rounded-full border border-sj-line px-3 py-1.5 tabular-nums">
              {row.label} · {row.value}
            </span>
          ))}
        </div>
      </DashboardPanel>
      {referrals ? (
        <div id="referrals" className="scroll-mt-24">
          <DashboardPanel title="Alumni referral leads" description="Openings your alumni flagged at their companies. Contact the employer to bring the role to students.">
            {referrals.length ? (
              <ul className="space-y-2">
                {referrals.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-medium">
                        {r.role_title} · {r.company}
                      </p>
                      <p className="text-[0.8125rem] text-muted-foreground">
                        From {referrerNames.get(r.alumni_id) || "an alumnus"} · {formatPkDate(r.created_at)}
                        {r.link ? (
                          <>
                            {" · "}
                            <a href={r.link} target="_blank" rel="noopener noreferrer nofollow" className="text-primary hover:underline">
                              Job link
                            </a>
                          </>
                        ) : null}
                      </p>
                      {r.note ? <p className="text-[0.8125rem] text-muted-foreground">{r.note}</p> : null}
                    </div>
                    <ReferralStatusSelect id={r.id} status={r.status} disabled={!canMutate} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No referrals yet. Alumni can share openings from their home page.</p>
            )}
          </DashboardPanel>
        </div>
      ) : null}
    </CampusFrame>
  )
}
