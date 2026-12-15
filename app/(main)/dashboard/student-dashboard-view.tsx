import Link from "next/link"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { ArrowRight, Bookmark, CalendarClock, Check, FileText, Globe, Handshake, Send, Sparkles, Trophy, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { jobLiveForStudent, loadCampusReviews, type ReviewableJob } from "@/lib/jobs/moderation"
import { EventRsvpButton } from "@/components/portal/EventRsvpButton"
import { StudentJobList, type StudentHomeJob } from "@/components/student/StudentJobList"
import { loadStudentCampus } from "@/lib/campus/student-campus"
import { coalesceRelation } from "@/lib/dashboard/relations"
import { fetchFeedPosts } from "@/lib/feed/queries"
import { studentCompleteness } from "@/lib/profile/completeness"
import { parseCareerHistory } from "@/lib/profile/career"
import { formatSalary } from "@/lib/jobs/salary"
import { cn, formatRelativeTime, getInitials } from "@/lib/utils"
import { one } from "@/components/feed/types"
import { Button } from "@/components/ui/button"
import { ReferralDialog } from "@/components/alumni/ReferralDialog"
import { Card, CardContent } from "@/components/ui/card"
import { APP_TIMEZONE, pkDayKey, pkGreeting } from "@/lib/datetime"

type JobJoin = {
  id: string
  title: string
  job_type?: string | null
  category?: string | null
  location?: string | null
  is_remote?: boolean | null
  created_at?: string
  salary_min?: number | null
  salary_max?: number | null
  salary_currency?: string | null
  application_deadline?: string | null
  recruiter_profiles?: { company_name?: string | null; logo_url?: string | null } | { company_name?: string | null; logo_url?: string | null }[] | null
}

type SwipeJobRow = { id: string; created_at: string; direction: string; jobs: JobJoin | JobJoin[] | null }
type MatchRow = { job_id: string | null; created_at: string; pipeline_status: string | null; is_archived: boolean | null }

const DAY_MS = 24 * 60 * 60 * 1000

/** Whole campus-calendar days from today to a YYYY-MM-DD deadline. */
function daysUntil(deadline: string | null | undefined, today: string) {
  if (!deadline) return null
  const [y, m, d] = deadline.slice(0, 10).split("-").map(Number)
  const [ty, tm, td] = today.split("-").map(Number)
  if (!y || !m || !d) return null
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / DAY_MS)
}

function toHomeJob(job: JobJoin | undefined, today: string, fallbackDate?: string): StudentHomeJob | null {
  if (!job?.id) return null
  const company = coalesceRelation(job.recruiter_profiles)
  const deadline = job.application_deadline ? job.application_deadline.slice(0, 10) : null
  return {
    id: job.id,
    title: job.title,
    job_type: job.job_type || null,
    location: job.location || null,
    is_remote: job.is_remote ?? null,
    created_at: job.created_at || fallbackDate || new Date().toISOString(),
    company: company?.company_name || null,
    logo: company?.logo_url || null,
    salary: formatSalary({ min: job.salary_min, max: job.salary_max, currency: job.salary_currency }),
    deadline,
    daysLeft: daysUntil(deadline, today),
  }
}

function applicationStatus(match: MatchRow | undefined): StudentHomeJob["status"] {
  if (!match || match.is_archived) return "applied"
  const stage = match.pipeline_status || "chatting"
  if (stage === "interview" || stage === "offer" || stage === "hired") return stage
  return "matched"
}

function eventDateParts(iso: string | null) {
  if (!iso) return null
  const date = new Date(iso)
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleString("en-GB", { timeZone: APP_TIMEZONE, ...options })
  return {
    month: part({ month: "short" }).toUpperCase(),
    day: part({ day: "numeric" }),
    time: part({ weekday: "short", hour: "numeric", minute: "2-digit" }),
  }
}

export async function StudentDashboardView({
  userId,
  fullName,
  isAlumni = false,
  university = null,
}: {
  userId: string
  fullName: string | null
  isAlumni?: boolean
  /** From the app shell (already loaded for the layout), so campus events can load in parallel. */
  university?: string | null
}) {
  const supabase = await createClient()
  const firstName = fullName?.split(" ")[0]
  const today = pkDayKey()

  const [swipeJobsRes, featuredRes, profileRes, studentRes, matchesRes, campusRsvps, feed, passedRes, campus] = await Promise.all([
    // jobs(*) rather than named columns: a column missing in production fails the whole query.
    supabase
      .from("job_swipes")
      .select("id, created_at, direction, jobs(*, recruiter_profiles(company_name, logo_url))")
      .eq("student_id", userId)
      .in("direction", ["right", "saved"])
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("jobs")
      .select("*, recruiter_profiles(company_name, logo_url, is_approved)")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase.from("profiles").select("avatar_url, bio, profile_video_url").eq("id", userId).maybeSingle(),
    supabase.from("student_profiles").select("*").eq("id", userId).maybeSingle(),
    supabase.from("matches").select("job_id, created_at, pipeline_status, is_archived").eq("student_id", userId).limit(200),
    supabase.from("campus_event_rsvps").select("event_id").eq("student_id", userId).limit(80),
    fetchFeedPosts(supabase, { limit: 2 }),
    supabase.from("job_swipes").select("job_id").eq("student_id", userId).eq("direction", "left").limit(1000),
    loadStudentCampus(supabase, { userId, university, isAlumni }),
  ])

  const swipeJobs = (swipeJobsRes.data || []) as SwipeJobRow[]
  const matchRows = (matchesRes.data || []) as MatchRow[]
  const matchByJob = new Map(matchRows.filter((row) => row.job_id).map((row) => [row.job_id as string, row]))

  const appliedJobs = swipeJobs
    .filter((row) => row.direction === "right")
    .map((row) => {
      const job = toHomeJob(coalesceRelation(row.jobs), today, row.created_at)
      return job ? { ...job, status: applicationStatus(matchByJob.get(job.id)) } : null
    })
    .filter(Boolean) as StudentHomeJob[]
  const appliedIds = new Set(appliedJobs.map((job) => job.id))
  const savedJobs = swipeJobs
    .filter((row) => row.direction === "saved")
    .map((row) => toHomeJob(coalesceRelation(row.jobs), today, row.created_at))
    .filter((job): job is StudentHomeJob => Boolean(job && !appliedIds.has(job.id)))
  const seen = new Set([...savedJobs, ...appliedJobs].map((job) => job.id))

  // Same rule as Discover: only jobs this student's campus approved, from verified companies,
  // not ones the student already passed on, and not past their deadline.
  const featuredRows = (featuredRes.data || []) as Array<JobJoin & ReviewableJob & { recruiter_profiles?: { is_approved?: boolean | null } | null }>
  const reviews = await loadCampusReviews(supabase, studentRes.data?.university, featuredRows.map((job) => job.id))
  const passed = new Set((passedRes.data || []).map((row) => row.job_id as string))
  const preferred = new Set<string>(studentRes.data?.preferred_job_categories || [])
  const recommendedJobs = featuredRows
    .filter((job) => {
      const company = coalesceRelation(job.recruiter_profiles) as { is_approved?: boolean | null } | null | undefined
      if (company?.is_approved !== true || passed.has(job.id) || seen.has(job.id)) return false
      return jobLiveForStudent(job, studentRes.data?.university, reviews)
    })
    // Roles in the student's chosen categories first; otherwise keep newest first.
    .sort((a, b) => Number(preferred.has(b.category || "")) - Number(preferred.has(a.category || "")))
    .map((job) => toHomeJob(job, today))
    .filter((job): job is StudentHomeJob => Boolean(job && (job.daysLeft == null || job.daysLeft >= 0)))
    .slice(0, 8)

  const closingSoon = savedJobs
    .filter((job) => job.daysLeft != null && job.daysLeft >= 0 && job.daysLeft <= 14)
    .sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))
    .slice(0, 3)

  const career = parseCareerHistory(studentRes.data)
  const completeness = studentCompleteness({
    avatar: profileRes.data?.avatar_url,
    bio: profileRes.data?.bio,
    university: studentRes.data?.university,
    skills: studentRes.data?.skills,
    resume: studentRes.data?.resume_url,
    hasResumeDocument: parseResumeLibrary((studentRes.data as { resume_document?: unknown } | null | undefined)?.resume_document).length > 0,
    video: profileRes.data?.profile_video_url,
    linkedin: studentRes.data?.linkedin_url,
    experience: career.work.length > 0,
    projects: career.projects.length > 0,
  })
  // The required-profile banner above the page already asks for the CV; don't ask twice.
  const cvMissing = !completeness.items.find((item) => item.id === "resume")?.done
  const remaining = completeness.items.filter((item) => !item.done && !(cvMissing && item.id === "resume"))

  const stageCount = (...stages: string[]) =>
    matchRows.filter((row) => !row.is_archived && stages.includes(row.pipeline_status || "chatting")).length
  const tracker = [
    { label: "Saved", value: savedJobs.length, href: "/saved", icon: Bookmark },
    { label: "Applied", value: appliedJobs.length, href: "/matches", icon: Send },
    { label: "Employer interested", value: matchRows.filter((row) => !row.is_archived).length, href: "/matches", icon: Users },
    { label: "Interviews", value: stageCount("interview"), href: "/matches", icon: CalendarClock },
    { label: "Offers", value: stageCount("offer", "hired"), href: "/matches", icon: Trophy },
  ]

  const going = new Set((campusRsvps.data || []).map((row) => row.event_id))
  const events = campus.events.slice(0, 3)

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] sm:text-[1.625rem]">
            {firstName ? `${pkGreeting()}, ${firstName}` : pkGreeting()}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
            {isAlumni
              ? "Find your next role, mentor students, and stay close to your campus."
              : recommendedJobs.length
                ? `${recommendedJobs.length} new role${recommendedJobs.length === 1 ? "" : "s"} approved for your campus.`
                : "Find roles your career office has approved for you."}
          </p>
        </div>
        <Button asChild className="w-fit rounded-full">
          <Link href="/discover">
            Browse jobs
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
      </header>

      {tracker.some((item) => item.value > 0) ? (
      <nav aria-label="Your applications" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tracker.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:border-primary/40 hover:bg-sj-lav-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <item.icon className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0">
              <span className="block text-xl font-semibold leading-none tabular-nums">{item.value}</span>
              <span className="mt-1 block truncate text-[12px] text-muted-foreground">{item.label}</span>
            </span>
          </Link>
        ))}
      </nav>
      ) : null}

      {isAlumni ? (
        // Alumni home (QA FEAT-8): ways to give back sit above the job tools.
        <section aria-labelledby="alumni-give-back" className="rounded-2xl border border-border bg-card p-5">
          <h2 id="alumni-give-back" className="font-heading text-lg font-semibold">
            Give back to your campus
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              { href: "/mentorship", title: "Mentor students", body: "Answer questions and share how you got your role." },
              { href: "/events", title: "Campus events", body: "Join fairs and alumni sessions from your career office." },
            ].map((tile) => (
              <Link key={tile.href} href={tile.href} className="rounded-xl border border-border p-4 transition-colors hover:border-primary">
                <p className="text-sm font-medium">{tile.title}</p>
                <p className="mt-1 text-[0.8125rem] text-muted-foreground">{tile.body}</p>
              </Link>
            ))}
            <ReferralDialog>
              <button type="button" className="rounded-xl border border-border p-4 text-left transition-colors hover:border-primary">
                <span className="block text-sm font-medium">Refer from your company</span>
                <span className="mt-1 block text-[0.8125rem] text-muted-foreground">
                  Share an opening and your career office brings it to students.
                </span>
              </button>
            </ReferralDialog>
          </div>
          <p className="mt-3 text-[0.8125rem] text-muted-foreground">
            <Link href="/profile/experience" className="text-primary hover:underline">
              Update your employment history
            </Link>{" "}
            so your career office can count your outcome.
          </p>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <StudentJobList userId={userId} recommended={recommendedJobs} saved={savedJobs} applied={appliedJobs} />

          {events.length ? (
          <section aria-labelledby="events-heading" className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id="events-heading" className="font-heading text-lg font-semibold">
                Upcoming events
              </h2>
              <Link href="/events" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
                See all
              </Link>
            </div>
            {events.length ? (
              <ul className="mt-3 divide-y divide-border">
                {events.map((event) => {
                  const when = eventDateParts(event.starts_at)
                  return (
                    <li key={event.id} className="flex items-center gap-4 py-3">
                      <div className="flex size-12 shrink-0 flex-col items-center justify-center rounded-xl bg-sj-lav text-sj-violet-deep">
                        {when ? (
                          <>
                            <span className="text-[10px] font-semibold tracking-wide">{when.month}</span>
                            <span className="text-lg font-bold leading-none">{when.day}</span>
                          </>
                        ) : (
                          <span className="text-[10px] font-semibold">TBA</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{event.title}</p>
                        <p className="truncate text-[0.8125rem] text-muted-foreground">
                          {[when?.time || "Date to be announced", event.location].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <EventRsvpButton eventId={event.id} going={going.has(event.id)} />
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </section>
          ) : null}
        </div>

        <aside className="space-y-4" aria-label="Your next steps">
          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="flex items-center gap-4">
                <div
                  className="grid size-16 shrink-0 place-items-center rounded-full"
                  style={{ background: `conic-gradient(var(--sj-violet) ${completeness.percent * 3.6}deg, var(--border) 0deg)` }}
                  aria-hidden
                >
                  <div className="grid size-[3.1rem] place-items-center rounded-full bg-card">
                    <span className="text-sm font-semibold tabular-nums">{completeness.percent}%</span>
                  </div>
                </div>
                <div>
                  <h2 className="font-heading font-semibold">
                    {remaining.length ? "Complete your profile" : cvMissing ? "Add your CV to finish" : "Your profile is complete"}
                  </h2>
                  <p className="text-[0.8125rem] text-muted-foreground">
                    {remaining.length
                      ? "Employers look for complete profiles first."
                      : cvMissing
                        ? "Use the banner at the top of the page."
                        : "Keep it current as you gain experience."}
                  </p>
                </div>
              </div>
              {remaining.length ? (
                <ul className="space-y-1">
                  {remaining.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-sj-lav-2"
                      >
                        <span className="flex items-center gap-2">
                          <span className="size-4 rounded-full border-2 border-border" aria-hidden />
                          {item.label}
                        </span>
                        <span className="text-[12px] font-semibold text-primary">Add</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : cvMissing ? null : (
                <p className="flex items-center gap-2 text-sm text-sj-green">
                  <Check className="size-4" aria-hidden /> All done
                </p>
              )}
            </CardContent>
          </Card>

          {closingSoon.length ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <h2 className="font-heading font-semibold">Saved jobs closing soon</h2>
                <ul className="space-y-2">
                  {closingSoon.map((job) => (
                    <li key={job.id}>
                      <Link href={`/jobs/${job.id}`} className="block rounded-lg px-2 py-1.5 hover:bg-sj-lav-2">
                        <span className="block truncate text-sm font-medium">{job.title}</span>
                        <span className="block text-[12px] text-muted-foreground">
                          {job.company || "Employer"} ·{" "}
                          <span className={cn((job.daysLeft ?? 99) <= 3 && "font-medium text-sj-red")}>
                            {job.daysLeft === 0 ? "closes today" : `${job.daysLeft} day${job.daysLeft === 1 ? "" : "s"} left`}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="space-y-2 p-5">
              <h2 className="font-heading font-semibold">Career center</h2>
              <ul>
                {[
                  { href: "/appointments", label: "Book an appointment", icon: Handshake },
                  { href: "/resume", label: "Build your resume", icon: FileText },
                  { href: "/career-office", label: "Career resources", icon: Sparkles },
                  { href: "/opportunities", label: "International programs", icon: Globe },
                ].map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-sj-lav-2">
                      <item.icon className="size-4 text-primary" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {feed.posts.length ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-heading font-semibold">From your campus</h2>
                  <Link href="/feed" className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline">
                    See all
                  </Link>
                </div>
                <ul className="space-y-3">
                  {feed.posts.slice(0, 2).map((post) => {
                    const author = one(post.profiles)
                    return (
                      <li key={post.id} className="flex items-start gap-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold">
                          {getInitials(author?.full_name || "Member")}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {author?.full_name || "Member"}{" "}
                            <span className="font-normal text-muted-foreground">· {formatRelativeTime(post.created_at)}</span>
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[0.8125rem] text-muted-foreground">{post.body}</p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
