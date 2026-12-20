import Link from "next/link"
import { Bookmark } from "lucide-react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { cn, formatDate } from "@/lib/utils"
import { deadlineLabel, deadlinePassed, deadlineSoon, formatDeadline } from "@/lib/jobs/deadline"
import { formatSalary } from "@/lib/jobs/salary"
import { humanLabel } from "@/lib/status-label"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { SavedJobActions } from "@/components/saved/SavedJobActions"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { Button } from "@/components/ui/button"

type SavedCompany = { company_name?: string | null; logo_url?: string | null }

type SavedJob = {
  id: string
  title: string
  is_active: boolean | null
  job_type: string | null
  location: string | null
  is_remote: boolean | null
  salary_min?: number | null
  salary_max?: number | null
  salary_currency?: string | null
  compensation_note?: string | null
  application_deadline?: string | null
  recruiter_profiles: SavedCompany | SavedCompany[] | null
}

type SavedRow = {
  id: string
  created_at: string
  job_id: string
  jobs: SavedJob | SavedJob[] | null
}

type SavedFilter = "all" | "soon" | "closed"

/** "Closing soon" here matches the "Closes in N days" wording on job cards. */
const SOON_DAYS = 7

function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] || null : value
}

export default async function SavedJobsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams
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

  const rows = saved.map((row) => {
    const job = one(row.jobs)
    const closed = !job || job.is_active === false || deadlinePassed(job.application_deadline)
    return { row, job, closed, soon: !closed && deadlineSoon(job?.application_deadline, SOON_DAYS) }
  })
  const counts = {
    all: rows.length,
    soon: rows.filter((r) => r.soon).length,
    closed: rows.filter((r) => r.closed).length,
  }
  const filter: SavedFilter = show === "soon" || show === "closed" ? show : "all"
  const visible = filter === "all" ? rows : rows.filter((r) => r[filter])

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader
        title="Saved jobs"
        description={
          rows.length
            ? "Jobs you saved for later. Apply before they close."
            : "Bookmark roles while browsing Discover, then come back here to apply."
        }
        action={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/discover">Back to Discover</Link>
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
        <>
          <FilterPills
            label="Filter saved jobs"
            current={filter}
            items={[
              { id: "all", label: "All", count: counts.all, href: "/saved" },
              { id: "soon", label: "Closing soon", count: counts.soon, href: "/saved?show=soon" },
              { id: "closed", label: "Closed", count: counts.closed, href: "/saved?show=closed" },
            ]}
          />
          {!visible.length ? (
            <p className="rounded-2xl border border-dashed border-sj-line p-5 text-sm text-sj-muted">
              {filter === "soon"
                ? `None of your saved jobs close in the next ${SOON_DAYS} days.`
                : "None of your saved jobs have closed."}
            </p>
          ) : (
            <section aria-label="Saved jobs" className="overflow-hidden rounded-2xl border border-sj-line bg-white">
              <div aria-hidden className={cn(COLUMNS, "hidden border-b border-sj-line px-5 py-3 text-[0.8125rem] font-semibold text-sj-muted")}>
                <span>Job</span>
                <span>Pay</span>
                <span>Closes</span>
                <span />
              </div>
              <ul className="divide-y divide-sj-line">
                {visible.map(({ row, job, closed, soon }) => {
                  if (!job) {
                    return (
                      <li key={row.id} className={cn(COLUMNS, "grid gap-3 px-5 py-4")}>
                        <div className="min-w-0 md:col-span-2">
                          <p className="font-semibold text-sj-ink-2">This job is no longer available</p>
                          <p className="text-[0.8125rem] text-sj-muted">Saved {formatDate(row.created_at)}</p>
                        </div>
                        <ClosesCell closed soon={false} deadline={null} />
                        <SavedJobActions swipeId={row.id} jobId={row.job_id} jobTitle="This job" userId={user.id} isActive={false} unavailable />
                      </li>
                    )
                  }
                  const company = one(job.recruiter_profiles)
                  const place = job.is_remote ? "Remote" : job.location
                  const pay = formatSalary({
                    min: job.salary_min,
                    max: job.salary_max,
                    currency: job.salary_currency,
                    note: job.compensation_note,
                  })
                  return (
                    <li key={row.id} className={cn(COLUMNS, "grid gap-3 px-5 py-4")}>
                      <div className="min-w-0">
                        <h2 className="text-[0.9375rem] font-semibold">
                          <Link
                            href={`/jobs/${job.id}`}
                            className={cn("hover:underline", closed ? "text-sj-muted" : "text-sj-ink")}
                          >
                            {job.title}
                          </Link>
                        </h2>
                        <p className="text-[0.8125rem] text-sj-muted">
                          {[company?.company_name, place, job.job_type ? humanLabel(job.job_type) : null].filter(Boolean).join(" · ") ||
                            "Employer"}
                        </p>
                      </div>
                      <p className="text-sm text-sj-ink-2">
                        <span className="sr-only">Pay: </span>
                        {pay || "Not listed"}
                      </p>
                      <ClosesCell closed={closed} soon={soon} deadline={job.application_deadline} />
                      <SavedJobActions swipeId={row.id} jobId={job.id} jobTitle={job.title} userId={user.id} isActive={!closed} />
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

/** Phones stack each job; from md the four columns line up under the header row. */
const COLUMNS = "md:grid md:grid-cols-[minmax(0,1fr)_10rem_9rem_12rem] md:items-center md:gap-4"

function ClosesCell({ closed, soon, deadline }: { closed: boolean; soon: boolean; deadline?: string | null }) {
  if (closed) return <p className="text-sm text-sj-muted">Closed</p>
  if (soon) return <p className="text-sm font-semibold text-sj-amber">{deadlineLabel(deadline)}</p>
  const date = formatDeadline(deadline)
  return (
    <p className="text-sm text-sj-ink-2">
      {date ? <span className="md:sr-only">Closes </span> : null}
      {date || "No deadline"}
    </p>
  )
}
