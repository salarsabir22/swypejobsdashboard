import { Suspense } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Briefcase,
  Building2,
  BarChart3,
  Calendar,
  ClipboardCheck,
  Megaphone,
  Globe,
  Handshake,
  TrendingUp,
  TriangleAlert,
  UserRound,
  Users,
} from "lucide-react"
import { loadCampusSnapshot } from "@/lib/campus/metrics"
import { canCampus, requireCampusCapability, scopedCampus } from "@/lib/campus/rbac"
import { campusQueryHref } from "@/lib/campus/reports"
import { fmtNum, fmtSourced, pctChange } from "@/lib/campus/format"
import { nextCampusEvent } from "@/lib/campus/helpers"
import { createAdminClient } from "@/lib/supabase/admin"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { CampusHomeKpi } from "@/components/campus/CampusHomeKpi"
import { CampusHomeToolbar } from "@/components/campus/CampusHomeToolbar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { APP_TIMEZONE } from "@/lib/datetime"
import { listPartnershipRequests } from "@/lib/campus/partnership"
import { countPendingApprovals } from "@/lib/campus/approval-queue"

const PANEL = "campus-raised border-0"

/** Weekly bars as in the Today design: grey bars, this week in violet, the count above each. */
function WeeklyBars({ weeks }: { weeks: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...weeks.map((w) => w.value))
  return (
    <div className="flex h-48 items-end gap-2 sm:gap-3" role="img" aria-label={weeks.map((w) => `${w.label}: ${w.value}`).join(", ")}>
      {weeks.map((week, i) => {
        const last = i === weeks.length - 1
        return (
          <div key={week.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className={cn("text-xs tabular-nums", last ? "font-bold text-sj-ink" : "text-sj-muted")}>{week.value}</span>
            <div
              className={cn("w-full rounded-t-md", last ? "bg-sj-violet" : "bg-[#E7E7EA]")}
              // Leave room for the count above and the date below the tallest bar.
              style={{ height: `${Math.max(3, Math.round((week.value / max) * 72))}%` }}
            />
            <span className={cn("truncate text-[11px]", last ? "font-bold text-sj-ink" : "text-sj-muted")}>{week.label}</span>
          </div>
        )
      })}
    </div>
  )
}
const ICON = "bg-sj-lav text-sj-violet-deep"

function eventWhen(iso?: string | null) {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString("en-GB", { timeZone: APP_TIMEZONE, month: "short", day: "numeric", year: "numeric" })
}

export default async function CampusHomePage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const params = await searchParams
  const access = await requireCampusCapability("view_home")
  const uni = scopedCampus(access, params.campus)
  const admin = createAdminClient()

  const [snapshot, reviewsRes, partnerRequests, meRes] = await Promise.all([
    loadCampusSnapshot(access, uni, params.range, { from: params.from, to: params.to }),
    // Same queue and rule as Review's Pending tab and Pending items.
    countPendingApprovals(uni),
    // Employers who asked this campus, not the invites staff sent out.
    listPartnershipRequests(uni || null),
    admin.from("profiles").select("full_name").eq("id", access.userId).maybeSingle(),
  ])
  const firstName = (meRes.data?.full_name || "").trim().split(/\s+/)[0] || ""
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: APP_TIMEZONE, hour: "2-digit", hour12: false }))
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"
  const todayLabel = new Date().toLocaleDateString("en-GB", {
    timeZone: APP_TIMEZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
  })
  const canExport = canCampus(snapshot.access, "export")
  const canAct = canCampus(snapshot.access, "view_actions")

  const pendingJobs = reviewsRes
  const pendingEmployers = partnerRequests.length
  const atRisk = snapshot.engagement.atRiskDepartments.length
  const jobPosts = snapshot.market.jobPostsInRange
  // Shared definition (QA DATA-5): distinct students placed by survey or hired on the platform.
  const placed = snapshot.outcomes.placedStudents
  const appsDelta = pctChange(snapshot.engagement.dailyApplications.map((row) => row.value))
  const prevCohort = snapshot.outcomes.cohorts.length >= 2 ? snapshot.outcomes.cohorts[snapshot.outcomes.cohorts.length - 2] : null
  const currCohort = snapshot.outcomes.cohorts.length ? snapshot.outcomes.cohorts[snapshot.outcomes.cohorts.length - 1] : null
  const prevRate = prevCohort && prevCohort.n ? prevCohort.placed / prevCohort.n : null
  const currRate = currCohort && currCohort.n ? currCohort.placed / currCohort.n : null
  const placeDelta =
    prevRate != null && prevRate > 0 && currRate != null ? Math.round(((currRate - prevRate) / prevRate) * 100) : null
  const event = nextCampusEvent(snapshot.operations.events)
  const international = snapshot.market.internationalPrograms
  const windowLabel =
    snapshot.period.id === "custom"
      ? snapshot.period.label
      : snapshot.period.days
        ? `the last ${snapshot.period.days} days`
        : "all time"
  const nps =
    snapshot.market.employerNps.value != null
      ? { row: snapshot.market.employerNps, label: "Employer NPS" }
      : snapshot.operations.npsOffice.value != null
        ? { row: snapshot.operations.npsOffice, label: "Career office NPS" }
        : { row: snapshot.operations.npsPlatform, label: "Platform NPS" }
  const href = (path: string) => campusQueryHref(path, snapshot)
  // Placements here count all time, so the link opens Outcomes on All time too (DEV-42).
  const allTimeHref = (path: string) => campusQueryHref(path, { access: snapshot.access, period: { ...snapshot.period, id: "all", from: null, to: null } })
  const weekly = snapshot.engagement.weeklyApplications || []
  const activeStudents = snapshot.kpis.activeStudentsMonth.value
  const interviewed = snapshot.engagement.funnel.find((step) => step.label === "Interview")?.value ?? 0
  const quietSeniors = snapshot.engagement.quietSeniorsTotal || 0

  const pending = [
    {
      href: "/campus/jobs",
      title: "New job posts",
      count: jobPosts,
      hint: `${fmtNum(snapshot.market.openJobs)} open roles now`,
      icon: Briefcase,
    },
    {
      href: "/campus/applications",
      title: "Student applications",
      count: snapshot.engagement.applicationsWeek,
      hint: `${fmtNum(snapshot.engagement.applicants)} unique applicants`,
      icon: Users,
    },
    {
      href: "/campus/employers#requests",
      title: "Partnership requests",
      count: pendingEmployers,
      hint: "Employers waiting for your answer",
      icon: Building2,
    },
    {
      // The zero-activity list itself, not the departments overview.
      href: "/campus/actions?segment=zero",
      // Same unit as the Departments page headline: students, not departments.
      title: "Students who haven't started",
      count: snapshot.engagement.zeroActivityTotal,
      hint: `Never applied, saved or swiped${atRisk ? ` · ${atRisk} programme${atRisk === 1 ? "" : "s"} with low activity` : ""}`,
      icon: TriangleAlert,
    },
    {
      href: "/campus/approvals",
      title: "Job approvals",
      count: pendingJobs,
      hint: "Waiting for your first review",
      icon: ClipboardCheck,
    },
    {
      href: "/campus/events",
      title: "Event registrations",
      count: snapshot.engagement.rsvps,
      hint: `${fmtNum(snapshot.operations.events.length)} campus events`,
      icon: Calendar,
    },
    {
      href: "/campus/opportunities",
      title: "Study abroad programmes",
      count: international,
      hint: "Listings your students can see",
      icon: Globe,
    },
  ]

  const needs = [
    {
      href: "/campus/approvals",
      count: pendingJobs,
      title: "Jobs waiting for approval",
      hint: "Students can’t see these until you approve them",
      cta: "Review",
    },
    {
      href: "/campus/employers#requests",
      count: pendingEmployers,
      title: "Employers asking to partner",
      hint: "They can post to your campus once you approve",
      cta: "Review",
    },
    {
      href: "/campus/appointments",
      count: snapshot.engagement.advisingToday || 0,
      title: "Advising sessions today",
      hint: "Booked with your advisors for today",
      cta: "Open",
    },
    {
      // The zero-activity list itself, not the departments overview.
      href: "/campus/actions?segment=zero",
      count: snapshot.engagement.zeroActivityTotal,
      title: "Students who haven't started",
      hint: `Never applied, saved or swiped${atRisk ? ` · ${atRisk} programme${atRisk === 1 ? "" : "s"} with low activity` : ""}`,
      cta: "Open",
    },
  ].filter((row) => row.count > 0)

  // "Needs you today" and the stat cards already show some of these; list only the rest.
  const shownAbove = new Set(["/campus/applications", ...needs.map((row) => row.href)])
  const otherQueues = pending.filter((row) => !shownAbove.has(row.href))

  const actions = [
    { href: "/campus/approvals", label: "Approve jobs", icon: ClipboardCheck, show: canAct },
    { href: "/campus/events", label: "Manage events", icon: Calendar, show: canCampus(snapshot.access, "view_events") },
    { href: "/campus/reports", label: "View reports", icon: BarChart3, show: canCampus(snapshot.access, "view_reports") },
    { href: "/campus/announcements", label: "Add announcement", icon: Megaphone, show: canAct },
  ].filter((item) => item.show)

  const insights = [
    {
      icon: TrendingUp,
      // Who applied, not the whole People list.
      href: "/campus/applications",
      value: snapshot.engagement.registered
        ? `${Math.round((snapshot.engagement.applicants / snapshot.engagement.registered) * 100)}%`
        : "—",
      copy: `of ${fmtNum(snapshot.engagement.registered)} registered students applied in ${windowLabel}`,
    },
    {
      icon: Handshake,
      href: "/campus/operations",
      value: nps.row.value == null ? "—" : fmtNum(Math.round(nps.row.value)),
      copy: nps.row.n ? `${nps.label} from ${nps.row.n} live survey responses` : `${nps.label} · no responses yet`,
    },
    {
      icon: Building2,
      href: "/campus/market#employers",
      value: fmtNum(snapshot.market.activeEmployers),
      copy: `employers posted or got applications in ${windowLabel} · ${fmtNum(snapshot.market.newEmployers)} new`,
    },
  ]

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources={false}
      showRange={false}
      hideEyebrow
      title={firstName ? `${greeting}, ${firstName}` : greeting}
      description={todayLabel}
      actions={
        <Suspense fallback={null}>
          <CampusHomeToolbar
            current={snapshot.period.id}
            from={snapshot.period.from}
            to={snapshot.period.to}
            campus={uni}
            canExport={canExport}
          />
        </Suspense>
      }
    >
      <section aria-labelledby="needs-today" className="rounded-2xl border border-sj-line bg-white p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="needs-today" className="font-display text-xl font-bold tracking-[-0.02em]">
            Needs you today
          </h2>
          <span className="text-[0.8125rem] text-sj-muted">{needs.length ? `${needs.length} to look at` : "All clear"}</span>
        </div>
        {needs.length ? (
          <ul className="mt-3 divide-y divide-sj-line">
            {needs.map((row) => (
              <li key={row.title}>
                <Link href={href(row.href)} className="group flex items-center gap-4 py-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sj-lav font-display text-lg font-bold text-sj-violet-deep tabular-nums">
                    {row.count}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug text-sj-ink sm:truncate">{row.title}</span>
                    <span className="block text-sm text-sj-muted sm:truncate">{row.hint}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-sj-ink group-hover:underline">{row.cta} →</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-sj-muted">Nothing is waiting on you. New requests will show up here.</p>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <CampusHomeKpi
          href={href("/campus/engagement")}
          icon={Users}
          label="Active students"
          value={activeStudents == null ? "—" : fmtNum(activeStudents)}
          detail={`Of ${fmtNum(snapshot.engagement.registered)} signed up · active in ${windowLabel}`}
          tone="navy"
        />
        <CampusHomeKpi
          href={href("/campus/applications")}
          icon={UserRound}
          label="Applications"
          value={fmtNum(snapshot.engagement.applicationsMonth)}
          delta={appsDelta}
          detail={`${fmtNum(snapshot.engagement.applicants)} of ${fmtNum(snapshot.engagement.registered)} students · ${snapshot.engagement.appsPerStudent} apps each`}
          tone="blue"
        />
        <CampusHomeKpi
          href={href("/campus/outcomes")}
          icon={Calendar}
          label="Interviews"
          value={fmtNum(interviewed)}
          detail="Students who reached an interview or further"
          tone="white"
        />
        <CampusHomeKpi
          href={allTimeHref("/campus/outcomes#placements")}
          icon={Handshake}
          label="Placements"
          value={fmtNum(placed)}
          delta={placeDelta}
          detail={`Students placed (each counted once) · ${fmtNum(snapshot.outcomes.hiredStudents)} hired on SwypeJobs · ${fmtSourced(snapshot.kpis.placementRate, "pct")} survey rate`}
          tone="wash"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(18rem,1fr)]">
        <Card className={PANEL}>
          <CardContent className="p-5">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Applications per week</h2>
              <Link href={href("/campus/reports")} className="text-sm font-semibold text-sj-ink underline-offset-2 hover:underline">
                All reports
              </Link>
            </div>
            <WeeklyBars weeks={weekly} />
          </CardContent>
        </Card>

        <Card className={PANEL}>
          <CardContent className="flex h-full flex-col p-5">
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Seniors with no applications</h2>
            <p className="mt-1 text-sm text-sj-muted">
              {quietSeniors
                ? `${fmtNum(quietSeniors)} final-year student${quietSeniors === 1 ? " hasn't" : "s haven't"} applied anywhere yet.`
                : "Every final-year student has applied somewhere."}
            </p>
            {quietSeniors ? (
              <ul className="mt-3 space-y-2 text-sm">
                {(snapshot.engagement.quietSeniorsByProgram || []).map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-3">
                    <span className="truncate text-sj-ink">{row.label}</span>
                    <span className="font-semibold tabular-nums">{row.value}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {quietSeniors && canAct ? (
              <div className="mt-auto pt-5">
                <Button asChild variant="outline" className="h-11 w-full rounded-full sm:h-10">
                  <Link href={href("/campus/actions?segment=seniors")}>Send them a nudge</Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className={PANEL}>
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Other queues</h2>
              <Link href={href("/campus/pending")} className="text-sm font-semibold text-sj-ink hover:underline">
                View all
              </Link>
            </div>
            <ul className="space-y-1">
              {otherQueues.map((row) => (
                <li key={row.title}>
                  <Link
                    href={href(row.href)}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1.5 text-sm text-[#0E0E10] hover:bg-sj-lav-2"
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", ICON)}>
                      <row.icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{row.title}</span>
                      <span className="block truncate text-[12px] text-sj-muted">{row.hint}</span>
                    </span>
                    <span className="rounded-full bg-sj-stone px-2.5 py-1 text-[0.8125rem] font-semibold tabular-nums">
                      {row.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className={PANEL}>
          <CardContent className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Quick actions</h2>
            <ul className="space-y-1">
              {actions.map((item) => (
                <li key={item.href}>
                  <Link
                    href={href(item.href)}
                    className="flex min-h-11 items-center gap-3 rounded-2xl px-2 text-sm font-medium text-[#0E0E10] hover:bg-sj-lav-2"
                  >
                    <span className={cn("grid size-7 place-items-center rounded-full", ICON)}>
                      <item.icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <span className="flex-1">{item.label}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-sj-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.9fr)]">
        <Card className={PANEL}>
          <CardContent className="p-5">
            <h2 className="mb-4 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Key insights</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {insights.map((item) => (
                <Link
                  key={item.href}
                  href={href(item.href)}
                  className="group flex items-center gap-3 rounded-xl border border-sj-line bg-white p-3.5 transition-colors hover:border-sj-line-2 sm:block sm:p-4"
                >
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", ICON)}>
                    <item.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                  <p className="text-xl sm:mt-3 font-semibold tabular-nums text-[#0E0E10]">{item.value}</p>
                  <p className="mt-1 text-[0.8125rem] leading-snug text-sj-muted">{item.copy}</p>
                  <p className="mt-2 hidden text-[12px] font-semibold text-sj-violet-deep opacity-0 transition-opacity group-hover:opacity-100 sm:block">
                    Open list →
                  </p>
                  </div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Flat card, same as the rest of the page; with no event it asks for one instead of advertising a fair. */}
        <article className="flex min-h-[13.5rem] flex-col justify-end rounded-2xl border border-sj-lav-line bg-sj-lav-2 p-5">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-sj-violet-deep">
            {event?.kind ? event.kind.replace(/_/g, " ") : "Next event"}
          </p>
          <p className="mt-2 font-heading text-xl font-semibold text-sj-ink">{event?.title || "Nothing scheduled"}</p>
          <p className="mt-1 text-sm text-sj-muted">
            {event
              ? [eventWhen(event.starts_at), event.location, `${event.rsvps} RSVPs`, event.hires ? `${event.hires} hires` : null]
                  .filter(Boolean)
                  .join(" · ")
              : "Add a career fair, workshop or employer session so students can RSVP."}
          </p>
          <Button asChild className="mt-4 h-11 w-fit rounded-full sm:h-10">
            <Link href={href("/campus/events")}>{event ? "View details" : "Add an event"}</Link>
          </Button>
        </article>
      </div>
    </CampusFrame>
  )
}
