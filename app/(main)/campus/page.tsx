import { Suspense } from "react"
import Link from "next/link"
import {
  Briefcase,
  Building2,
  Calendar,
  Check,
  ClipboardCheck,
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
import { CampusTrendChart } from "@/components/campus/CampusTrendChart"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { APP_TIMEZONE } from "@/lib/datetime"

const PANEL = "campus-raised border-0"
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

  const [snapshot, reviewsRes, invitesRes, meRes] = await Promise.all([
    loadCampusSnapshot(access, uni, params.range, { from: params.from, to: params.to }),
    admin.from("campus_job_reviews").select("job_id, university, status").limit(200),
    uni
      ? admin.from("employer_invitations").select("id, status").eq("university", uni).eq("status", "pending")
      : admin.from("employer_invitations").select("id, status").eq("status", "pending").limit(80),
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
  const reviews = reviewsRes.data
  const invites = invitesRes.data
  const canExport = canCampus(snapshot.access, "export")
  const canAct = canCampus(snapshot.access, "view_actions")

  const pendingJobs = (reviews || []).filter(
    (row) => (!uni || row.university === uni) && (row.status === "pending" || !row.status || row.status === "held")
  ).length
  const pendingEmployers = (invites || []).length
  const atRisk = snapshot.engagement.atRiskDepartments.length
  const jobPosts = snapshot.market.jobPostsInRange
  // Shared definition (QA DATA-5): distinct students placed by survey or hired on the platform.
  const placed = snapshot.outcomes.placedStudents
  const appsDelta = pctChange(snapshot.engagement.dailyApplications.map((row) => row.value))
  const jobsDelta = pctChange(snapshot.market.dailyJobPosts.map((row) => row.value))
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
      href: "/campus/employers",
      title: "Employer verifications",
      count: pendingEmployers,
      hint: "Partners waiting on CDC review",
      icon: Building2,
    },
    {
      href: "/campus/departments",
      // Same unit as the Departments page headline: students, not departments.
      title: "Students with no activity",
      count: snapshot.engagement.zeroActivity.length,
      hint: `${atRisk} programme${atRisk === 1 ? "" : "s"} below campus activity`,
      icon: TriangleAlert,
    },
    {
      href: "/campus/approvals",
      title: "Job approvals",
      count: pendingJobs,
      hint: "Held or pending review",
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
      title: "International programs",
      count: international,
      hint: "Active listings on this campus",
      icon: Globe,
    },
  ]

  const needs = [
    {
      href: "/campus/approvals",
      count: pendingJobs,
      title: "Jobs waiting for approval",
      hint: "Held or pending review by the career center",
      cta: "Review",
    },
    {
      href: "/campus/employers",
      count: pendingEmployers,
      title: "Employers asking to partner",
      hint: "Partner requests waiting on your review",
      cta: "Review",
    },
    {
      href: "/campus/departments",
      count: snapshot.engagement.zeroActivity.length,
      title: "Students with no activity",
      hint: `${atRisk} programme${atRisk === 1 ? "" : "s"} below campus activity`,
      cta: "Open",
    },
  ].filter((row) => row.count > 0)

  const actions = [
    { href: "/campus/approvals", label: "Approve jobs", show: canAct },
    { href: "/campus/events", label: "Manage events", show: canCampus(snapshot.access, "view_events") },
    { href: "/campus/reports", label: "View reports", show: canCampus(snapshot.access, "view_reports") },
    { href: "/campus/announcements", label: "Add announcement", show: canAct },
  ].filter((item) => item.show)

  const insights = [
    {
      icon: TrendingUp,
      href: "/campus/applications",
      value: fmtNum(snapshot.engagement.applicationsMonth),
      copy:
        appsDelta == null
          ? `${fmtNum(snapshot.engagement.applicants)} applicants in ${windowLabel}`
          : `${appsDelta > 0 ? "+" : ""}${appsDelta}% vs the prior days in this window · ${fmtNum(snapshot.engagement.applicants)} applicants`,
    },
    {
      icon: Handshake,
      href: "/campus/operations",
      value: nps.row.value == null ? "—" : fmtNum(Math.round(nps.row.value)),
      copy: nps.row.n ? `${nps.label} from ${nps.row.n} live survey responses` : `${nps.label} · no responses yet`,
    },
    {
      icon: Globe,
      href: "/campus/opportunities",
      value: fmtNum(international),
      copy: "Live international programs on this campus",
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
          <span className="text-[13px] text-sj-muted">{needs.length ? `${needs.length} to look at` : "All clear"}</span>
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
                    <span className="block truncate font-semibold text-sj-ink">{row.title}</span>
                    <span className="block truncate text-sm text-sj-muted">{row.hint}</span>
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CampusHomeKpi
          href={href("/campus/market")}
          icon={Briefcase}
          label="New job posts"
          value={fmtNum(jobPosts)}
          delta={jobsDelta}
          detail={`In ${windowLabel} · ${fmtNum(snapshot.market.openJobs)} jobs and ${fmtNum(snapshot.market.internships)} internships live now`}
          tone="navy"
        />
        <CampusHomeKpi
          href={href("/campus/market#employers")}
          icon={Users}
          label="Active employers"
          value={fmtNum(snapshot.market.activeEmployers)}
          detail={`Posted or got applications in ${windowLabel} · ${fmtNum(snapshot.market.newEmployers)} new`}
          tone="white"
        />
        <CampusHomeKpi
          href={href("/campus/applications")}
          icon={UserRound}
          label="Student applications"
          value={fmtNum(snapshot.engagement.applicationsMonth)}
          delta={appsDelta}
          detail={`${fmtNum(snapshot.engagement.applicants)} of ${fmtNum(snapshot.engagement.registered)} students · ${snapshot.engagement.appsPerStudent} apps each`}
          tone="blue"
        />
        <CampusHomeKpi
          href={href("/campus/outcomes#placements")}
          icon={Handshake}
          label="Placements"
          value={fmtNum(placed)}
          delta={placeDelta}
          detail={`Students placed (each counted once) · ${fmtNum(snapshot.outcomes.hiredStudents)} hired on SwypeJobs · ${fmtSourced(snapshot.kpis.placementRate, "pct")} survey rate`}
          tone="wash"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(15rem,0.75fr)]">
        <Card className={PANEL}>
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Pending items</h2>
              <Link href={href("/campus/pending")} className="text-sm font-semibold text-sj-ink hover:underline">
                View all
              </Link>
            </div>
            <ul className="space-y-1">
              {pending.map((row) => (
                <li key={row.title}>
                  <Link
                    href={href(row.href)}
                    className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-1.5 text-sm text-[#0E0E10] hover:bg-sj-stone"
                  >
                    <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", ICON)}>
                      <row.icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{row.title}</span>
                      <span className="block truncate text-[12px] text-sj-muted">{row.hint}</span>
                    </span>
                    <span className="rounded-full bg-sj-stone px-2.5 py-1 text-[13px] font-semibold tabular-nums">
                      {row.count}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <CampusTrendChart
          title="Placement trends"
          description="Live job posts and student applications in this window."
          jobsKey="Job posts"
          appsKey="Applications"
          periodLabel={snapshot.period.label}
          points={snapshot.market.dailyJobPosts.map((row, i) => ({
            label: row.label,
            jobs: row.value,
            applications: snapshot.engagement.dailyApplications[i]?.value ?? 0,
          }))}
        />

        <Card className={cn(PANEL, "md:col-span-2 xl:col-span-1")}>
          <CardContent className="p-5">
            <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Quick actions</h2>
            <ul className="space-y-1">
              {actions.map((item) => (
                <li key={item.href}>
                  <Link
                    href={href(item.href)}
                    className="flex min-h-11 items-center gap-3 rounded-2xl px-2 text-sm font-medium text-[#0E0E10] hover:bg-sj-stone"
                  >
                    <span className={cn("grid size-7 place-items-center rounded-full", ICON)}>
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden />
                    </span>
                    {item.label}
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
                  className="group rounded-xl border border-sj-line bg-white p-4 transition-colors hover:border-sj-line-2"
                >
                  <span className={cn("grid size-10 place-items-center rounded-full", ICON)}>
                    <item.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <p className="mt-3 text-xl font-semibold tabular-nums text-[#0E0E10]">{item.value}</p>
                  <p className="mt-1 text-[13px] leading-snug text-sj-muted">{item.copy}</p>
                  <p className="mt-2 text-[12px] font-semibold text-sj-violet-deep opacity-0 transition-opacity group-hover:opacity-100">
                    Open list →
                  </p>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        <article className="relative min-h-[13.5rem] overflow-hidden rounded-2xl bg-[linear-gradient(160deg,#6D4AFF_0%,#4B2BD9_100%)] text-white">
          <div className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.18)_0%,rgba(255,255,255,0)_70%)]" />
          <div className="relative flex h-full min-h-[13.5rem] flex-col justify-end p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">
              {event?.kind ? event.kind.replace(/_/g, " ") : "Upcoming event"}
            </p>
            <p className="mt-2 font-heading text-xl font-semibold">{event?.title || "Career fair"}</p>
            <p className="mt-1 text-sm text-white/70">
              {event
                ? [eventWhen(event.starts_at), event.location, `${event.rsvps} RSVPs`, event.hires ? `${event.hires} hires` : null]
                    .filter(Boolean)
                    .join(" · ")
                : "No campus career fair is on the calendar yet."}
            </p>
            <Button asChild className="mt-4 h-10 w-fit rounded-full bg-white text-sj-ink hover:bg-sj-lav">
              <Link href={href("/campus/events")}>View details</Link>
            </Button>
          </div>
        </article>
      </div>
    </CampusFrame>
  )
}
