"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import Link from "next/link"
import { formatDate } from "@/lib/utils"
import { applicationStatus } from "@/lib/match/fit"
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

export function StudentMatchesView({ userId }: { userId: string }) {
  const [data, setData] = useState<StudentMatchesData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<"active" | "closed" | "passed">("active")
  const activeRequest = useRef<AbortController | null>(null)

  const loadApplications = useCallback(async () => {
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
          .select("id, job_id, created_at, jobs(id, title, job_type, recruiter_id, recruiter_profiles(company_name, logo_url))")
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
          className="grid grid-cols-2 overflow-hidden rounded-2xl border border-sj-line bg-white sm:grid-cols-5"
        >
          {(() => {
            const reached = (names: string[]) => rows.filter((r) => names.includes(r.status)).length
            const offer = reached(["Offer", "Hired"])
            const interview = offer + reached(["Interview"])
            const shortlisted = interview + reached(["Shortlisted", "Chatting"])
            const viewed = shortlisted + reached(["Viewed"])
            return [
              { n: appliedCount, label: "Applied", hint: "Employer has your profile" },
              { n: viewed, label: "Viewed", hint: "They opened it" },
              { n: shortlisted, label: "Shortlisted", hint: "They want to talk: chat is open" },
              { n: interview, label: "Interview", hint: "A time is booked" },
              { n: offer, label: "Offer", hint: "They made you an offer" },
            ]
          })().map((step) => (
            <li key={step.label} className="border-b border-r border-sj-line p-4 last:border-r-0 sm:border-b-0">
              <span className="font-display text-[1.5rem] font-bold leading-none tabular-nums text-sj-ink">{step.n}</span>
              <span className="mt-2 block text-sm font-semibold text-sj-ink">{step.label}</span>
              <span className="mt-0.5 block text-[0.8125rem] text-sj-muted">{step.hint}</span>
            </li>
          ))}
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
                aria-selected={view === key}
                onClick={() => setView(key)}
                className={
                  view === key
                    ? "inline-flex h-9 items-center rounded-full bg-sj-ink px-4 text-sm font-semibold text-white"
                    : "inline-flex h-9 items-center rounded-full border border-sj-line bg-white px-4 text-sm font-medium text-sj-ink-2 hover:bg-sj-lav-2"
                }
              >
                {label} · {count}
              </button>
            ))}
          </div>
          {view === "passed" ? null : rows.filter((r) => (view === "closed" ? r.status === "Closed" : r.status !== "Closed")).length === 0 ? (
            <p className="rounded-2xl border border-dashed border-sj-line px-5 py-10 text-center text-sm text-sj-muted">
              {view === "closed"
                ? "Nothing closed. A role moves here if the employer closes it or passes on you."
                : "No active applications. Closed ones are under Closed."}
            </p>
          ) : (
          <StudentApplicationList
            items={rows
              .filter((r) => (view === "closed" ? r.status === "Closed" : r.status !== "Closed"))
              .map(({ app, match, status, viewedAt }) => {
              const job = app.jobs
              const company = job?.recruiter_profiles
              const convId = conversationId(match)
              const href = convId ? `/chat/${convId}` : job?.id ? `/jobs/${job.id}` : null
              const meta = [
                `Applied ${formatDate(app.created_at)}`,
                viewedAt ? `Viewed ${formatDate(viewedAt)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
              return {
                id: app.id,
                href,
                title: job?.title || "Role",
                company: company?.company_name || null,
                logoUrl: company?.logo_url || null,
                meta,
                status,
              }
            })}
          />
          )}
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
