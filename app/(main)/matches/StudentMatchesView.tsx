"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { cn, formatDate } from "@/lib/utils"
import { formatSalary } from "@/lib/jobs/salary"
import { applicationStatus } from "@/lib/match/fit"
import { isAuthLockError } from "@/lib/supabase/lock-error"
import { STAGE_REACH, reachedApplicationStage, type ApplicationStageFilter } from "@/lib/match/application-stage"
import { withTimeout } from "@/lib/async"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { StudentApplicationList } from "./StudentApplicationList"
import { PassedJobsList } from "@/components/matches/PassedJobsList"
import { jobAsksQuestions } from "@/lib/jobs/screening"
import { Skeleton } from "@/components/ui/skeleton"

type JobJoin = {
  id?: string
  title?: string
  job_type?: string
  recruiter_id?: string
  location?: string | null
  is_remote?: boolean | null
  salary_min?: number | null
  salary_max?: number | null
  salary_currency?: string | null
  screening_questions?: unknown
  recruiter_profiles?: { company_name?: string; logo_url?: string | null } | null
}

type MatchListItem = {
  id: string
  job_id: string
  created_at: string
  pipeline_status?: string | null
  is_archived?: boolean
  conversations?: { id: string }[] | { id: string } | null
  jobs?: JobJoin | null
}

type ApplicationRow = {
  id: string
  job_id: string
  created_at: string
  jobs?: JobJoin | null
}

type StudentMatchesData = {
  matches: MatchListItem[]
  applications: ApplicationRow[]
  passed: ApplicationRow[]
  profileViews: { viewer_id: string; created_at: string }[]
  appliedCount: number
  savedCount: number
}

function conversationId(match: MatchListItem | undefined) {
  if (!match) return null
  const c = match.conversations
  return Array.isArray(c) ? c[0]?.id ?? null : c?.id ?? null
}

export function StudentMatchesView({
  userId,
  initialStage = null,
}: {
  userId: string
  initialStage?: ApplicationStageFilter | null
}) {
  const [data, setData] = useState<StudentMatchesData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<"active" | "closed" | "passed">("active")
  const [stage, setStageState] = useState<ApplicationStageFilter | null>(initialStage)
  const listRef = useRef<HTMLDivElement | null>(null)
  // Keep ?stage= in the address bar so a refresh or a shared link opens the same list.
  const setStage = (next: ApplicationStageFilter | null) => {
    setStageState(next)
    const url = new URL(window.location.href)
    if (next) url.searchParams.set("stage", next)
    else url.searchParams.delete("stage")
    window.history.replaceState(window.history.state, "", url.toString())
  }
  const activeRequest = useRef<AbortController | null>(null)

  const loadApplications = useCallback(async (attempt = 0) => {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    setLoading(true)
    setError(null)

    try {
      const supabase = createClient()
      const requests = Promise.all([
        supabase
          .from("matches")
          .select("id, job_id, created_at, pipeline_status, is_archived, jobs(id, title, job_type, recruiter_id, recruiter_profiles(company_name, logo_url)), conversations(id)")
          .eq("student_id", userId)
          .order("created_at", { ascending: false })
          .limit(100)
          .abortSignal(controller.signal),
        supabase
          .from("job_swipes")
          .select("id", { count: "exact", head: true })
          .eq("student_id", userId)
          .eq("direction", "right")
          .abortSignal(controller.signal),
        supabase
          .from("job_swipes")
          .select("id", { count: "exact", head: true })
          .eq("student_id", userId)
          .eq("direction", "saved")
          .abortSignal(controller.signal),
        supabase
          .from("job_swipes")
          // jobs(*) rather than named columns: a column missing in production fails the whole query.
          .select("id, job_id, created_at, jobs(*, recruiter_profiles(company_name, logo_url))")
          .eq("student_id", userId)
          .eq("direction", "right")
          .order("created_at", { ascending: false })
          .limit(100)
          .abortSignal(controller.signal),
        supabase
          .from("job_swipes")
          .select(
            "id, job_id, created_at, jobs(id, title, job_type, screening_questions, recruiter_id, recruiter_profiles(company_name, logo_url))"
          )
          .eq("student_id", userId)
          .eq("direction", "left")
          .order("created_at", { ascending: false })
          .limit(60)
          .abortSignal(controller.signal),
        supabase
          .from("profile_views")
          .select("viewer_id, created_at")
          .eq("student_id", userId)
          .limit(200)
          .abortSignal(controller.signal),
      ])
      const [matchesRes, appliedRes, savedRes, swipeRes, passedRes, viewsRes] = await withTimeout(
        requests,
        15_000,
        "Loading applications timed out. Please retry.",
        () => controller.abort()
      )
      const failure = [matchesRes, appliedRes, savedRes, swipeRes, passedRes, viewsRes].find((result) => result.error)
      if (failure?.error) throw new Error(failure.error.message)

      const matches = (matchesRes.data || []) as MatchListItem[]
      const applications = (swipeRes.data || []) as ApplicationRow[]
      const passed = (passedRes.data || []) as ApplicationRow[]
      setData({
        matches,
        applications,
        passed,
        profileViews: (viewsRes.data || []) as StudentMatchesData["profileViews"],
        appliedCount: appliedRes.count ?? applications.length,
        savedCount: savedRes.count ?? 0,
      })
    } catch (requestError) {
      if (activeRequest.current !== controller) return
      // DEV-51: a stolen sign-in lock is not a real failure; try again quietly.
      if (attempt < 2 && isAuthLockError(requestError)) {
        activeRequest.current = null
        setTimeout(() => void loadApplications(attempt + 1), 400 * (attempt + 1))
        return
      }
      setError(requestError instanceof Error ? requestError.message : "Could not load applications.")
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
        setLoading(false)
      }
    }
  }, [userId])

  useEffect(() => {
    void loadApplications()
    return () => {
      activeRequest.current?.abort()
      activeRequest.current = null
    }
  }, [loadApplications])

  if (loading && !data) {
    return (
      <div aria-busy="true" className="space-y-6">
        <DashboardPageHeader title="Applications" description="Loading your applications…" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => <Skeleton key={item} className="h-24 rounded-2xl" />)}
        </div>
        <Skeleton className="h-48 rounded-2xl" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <DashboardPageHeader title="Applications" description="Your applications could not be loaded." />
        <Card role="alert">
          <CardContent className="flex flex-col items-start gap-4 p-6">
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button type="button" onClick={() => void loadApplications()} loading={loading} loadingText="Retrying…">
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!data) {
    return (
      <Card role="alert">
        <CardContent className="flex flex-col items-start gap-4 p-6">
          <p className="text-sm text-muted-foreground">Applications are not available yet. Try again.</p>
          <Button type="button" onClick={() => void loadApplications()} loading={loading} loadingText="Retrying…">
            Retry
          </Button>
        </CardContent>
      </Card>
    )
  }

  const { matches, applications, passed, appliedCount, savedCount } = data
  const withChat = matches.filter((m) => conversationId(m)).length
  const viewedAtByRecruiter = new Map<string, string>()
  for (const row of data.profileViews) {
    const viewerId = row.viewer_id as string
    const at = row.created_at as string
    if (!viewedAtByRecruiter.has(viewerId)) viewedAtByRecruiter.set(viewerId, at)
  }
  const matchByJob = new Map(matches.map((m) => [m.job_id, m]))

  const statusCounts = { Applied: 0, Viewed: 0, Chatting: 0, Shortlisted: 0, Interview: 0, Offer: 0, Hired: 0, Closed: 0 }
  const rows = applications.map((app) => {
    const match = matchByJob.get(app.job_id)
    const recruiterId = app.jobs?.recruiter_id
    const status = applicationStatus({
      hasMatch: Boolean(match),
      pipeline: match?.pipeline_status,
      viewed: Boolean(recruiterId && viewedAtByRecruiter.has(recruiterId)),
      archived: Boolean(match?.is_archived),
    })
    statusCounts[status as keyof typeof statusCounts] = (statusCounts[status as keyof typeof statusCounts] || 0) + 1
    return {
      app,
      match,
      status,
      viewedAt: recruiterId ? viewedAtByRecruiter.get(recruiterId) ?? null : null,
    }
  })

  const reachedStage = (key: ApplicationStageFilter) =>
    rows.filter((r) => reachedApplicationStage(r.status, key))
  const listed =
    view === "closed"
      ? rows.filter((r) => r.status === "Closed")
      : stage
        ? reachedStage(stage)
        : rows.filter((r) => r.status !== "Closed")
  const showStage = (key: ApplicationStageFilter | null) => {
    setView("active")
    setStage(key)
    listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  return (
    <div className="space-y-8">
      <DashboardPageHeader
        title="Applications"
        description="Every job you applied to, and where it stands. Statuses change when the employer acts."
        action={
          <div className="flex flex-wrap gap-2">
            {withChat > 0 ? (
              <Button asChild variant="outline">
                <Link href="/chat">Open messages</Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href="/discover">Find more jobs</Link>
            </Button>
          </div>
        }
      />
      <div className="-mt-4 flex flex-wrap gap-x-4 text-sm">
        <Link href="/notifications" className="inline-flex min-h-11 items-center font-semibold text-sj-ink underline-offset-2 hover:underline">
          Notifications →
        </Link>
        <Link href="/saved" className="inline-flex min-h-11 items-center font-semibold text-sj-ink underline-offset-2 hover:underline">
          Saved jobs{savedCount ? ` · ${savedCount}` : ""} →
        </Link>
      </div>

      {appliedCount > 0 ? (
        <ol
          aria-label="Your applications by stage"
          className="grid grid-cols-3 overflow-hidden sm:grid-cols-6 rounded-2xl border border-sj-line bg-white"
        >
          {([
            { key: null, n: appliedCount, label: "Applied", hint: "Employer has your profile" },
            { key: "viewed", n: reachedStage("viewed").length, label: "Viewed", hint: "They opened your profile, no reply yet" },
            { key: "chatting", n: reachedStage("chatting").length, label: "Chatting", hint: "They messaged you" },
            { key: "shortlisted", n: reachedStage("shortlisted").length, label: "Shortlisted", hint: "They picked you for the next round" },
            { key: "interview", n: reachedStage("interview").length, label: "Interview", hint: "A time is booked" },
            { key: "offer", n: reachedStage("offer").length, label: "Offer", hint: "They made you an offer" },
          ] as const).map((step) => {
            const selected = step.key === null ? view === "active" && stage === null : stage === step.key
            const highlight = selected
            return (
              <li key={step.label} className="min-w-0 border-b border-r border-sj-line sm:border-b-0 sm:last:border-r-0">
                <button
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${step.n} ${step.label}: ${step.key ? "show these applications" : "show all applications"}`}
                  onClick={() => showStage(step.key)}
                  className={cn(
                    "block h-full w-full cursor-pointer px-0.5 py-3 text-center transition-colors hover:bg-sj-lav-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sj-violet sm:p-4 sm:text-left",
                    highlight && "bg-sj-lav-2"
                  )}
                >
                  <span
                    className={cn(
                      "block font-display text-xl font-bold leading-none tabular-nums sm:text-[1.5rem]",
                      highlight ? "text-sj-violet-deep" : "text-sj-ink"
                    )}
                  >
                    {step.n}
                  </span>
                  <span className="mt-1 block text-[0.6875rem] font-medium text-sj-ink sm:mt-2 sm:text-sm sm:font-semibold">{step.label}</span>
                  <span className="mt-0.5 hidden text-[0.8125rem] text-sj-muted sm:block">{step.hint}</span>
                </button>
              </li>
            )
          })}
        </ol>
      ) : null}

      {!applications.length ? (
        <Card className="px-6 py-14 text-center">
          <CardHeader>
            <CardTitle>No applications yet</CardTitle>
            <CardDescription className="mx-auto max-w-md">
              Jobs you apply to show up here, with their stage. When an employer shortlists you, a chat with them opens.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="mx-auto max-w-md list-inside list-decimal space-y-2 text-left font-body text-sm text-muted-foreground">
              <li>Finish your profile - bio, skills, and education.</li>
              <li>Build a resume (or add a portfolio link) so recruiters can download your CV.</li>
              <li>Apply to roles that fit; quality beats volume.</li>
            </ol>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild variant="outline">
                <Link href="/resume">Build resume</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/onboarding">Complete profile</Link>
              </Button>
              <Button asChild>
                <Link href="/discover">Discover jobs</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div ref={listRef} className="scroll-mt-20 space-y-4">
          <div role="tablist" aria-label="Filter applications" className="flex flex-wrap gap-2">
            {([
              ["active", "Active", rows.filter((r) => r.status !== "Closed").length],
              ["closed", "Closed", rows.filter((r) => r.status === "Closed").length],
              ["passed", "Passed", passed.length],
            ] as const).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key && !(key === "active" && stage)}
                onClick={() => {
                  setView(key)
                  setStage(null)
                }}
                className={
                  view === key && !(key === "active" && stage)
                    ? "inline-flex h-11 items-center rounded-full bg-sj-ink px-4 text-sm font-semibold text-white sm:h-9"
                    : "inline-flex h-11 items-center rounded-full border border-sj-line bg-white px-4 text-sm font-medium text-sj-ink-2 hover:bg-sj-lav-2 sm:h-9"
                }
              >
                {label} · {count}
              </button>
            ))}
          </div>
          {view === "active" && stage ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-sj-ink-2">
              <span>
                Showing <strong className="font-semibold text-sj-ink">{STAGE_REACH[stage].label}</strong> ·{" "}
                <span className="tabular-nums">{listed.length}</span>
              </span>
              <button
                type="button"
                onClick={() => setStage(null)}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-2 font-semibold text-sj-violet-deep underline-offset-2 hover:underline sm:min-h-0"
              >
                Show all
              </button>
            </div>
          ) : null}
          {view === "passed" ? null : listed.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-sj-line px-5 py-10 text-center text-sm text-sj-muted">
              {view === "closed"
                ? "Nothing closed. A role moves here if the employer closes it or passes on you."
                : stage
                  ? `No applications at ${STAGE_REACH[stage].label} yet.`
                  : "No active applications. Closed ones are under Closed."}
            </p>
          ) : (
          <StudentApplicationList
            items={listed
              .map(({ app, match, status, viewedAt }) => {
              const job = app.jobs
              const company = job?.recruiter_profiles
              const convId = conversationId(match)
              // The latest thing we have a date for: they matched, they looked, or you applied.
              const updated = [app.created_at, viewedAt, match?.created_at]
                .filter((at): at is string => Boolean(at))
                .reduce((latest, at) => (new Date(at).getTime() > new Date(latest).getTime() ? at : latest))
              const facts = [
                job?.is_remote ? "Remote" : job?.location,
                formatSalary({ min: job?.salary_min, max: job?.salary_max, currency: job?.salary_currency }),
              ]
                .filter(Boolean)
                .join(" · ")
              return {
                id: app.id,
                jobHref: job?.id ? `/jobs/${job.id}` : null,
                chatHref: convId ? `/chat/${convId}` : null,
                title: job?.title || "Role",
                company: company?.company_name || null,
                facts,
                updated: formatDate(updated),
                status,
              }
            })}
          />
          )}
          </div>
        </>
      )}

      {view === "passed" || !applications.length ? (
        passed.length === 0 ? (
          applications.length ? (
            <p className="rounded-2xl border border-dashed border-sj-line px-5 py-10 text-center text-sm text-sj-muted">
              Roles you pass on in Discover show up here, so you can change your mind.
            </p>
          ) : null
        ) : (
        <PassedJobsList
          userId={userId}
          items={passed.map((row) => {
            const job = row.jobs
            const company = job?.recruiter_profiles
            return {
              id: row.id,
              jobId: row.job_id,
              title: job?.title || "Role",
              company: company?.company_name || null,
              logoUrl: company?.logo_url || null,
              meta: `Passed ${formatDate(row.created_at)}`,
              hasMandatoryQuestions: jobAsksQuestions({ screening_questions: job?.screening_questions }),
            }
          })}
        />
        )
      ) : null}
    </div>
  )
}
