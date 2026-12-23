import Link from "next/link"
import { ArrowRight, Briefcase, Check, Inbox, Star, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/server"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardFocusBanner } from "@/components/dashboard/DashboardFocusBanner"
import { DashboardFunnel } from "@/components/dashboard/DashboardFunnel"
import { DashboardFeedRow } from "@/components/dashboard/DashboardFeedRow"
import { RecruiterDashboardCharts } from "@/components/dashboard/RecruiterDashboardCharts"
import { CompletenessCard } from "@/components/profile/CompletenessCard"
import { recruiterCompleteness } from "@/lib/profile/completeness"
import { cn, formatDate } from "@/lib/utils"
import { daysLastN, shortDayLabel } from "@/lib/dashboard/time-series"
import { Button } from "@/components/ui/button"
import { countCreatedBetween, weekOverWeekHint } from "@/lib/dashboard/period-metrics"
import { conversationChatHref } from "@/lib/dashboard/chat-links"
import { coalesceRelation } from "@/lib/dashboard/relations"
import { SHORTLISTED_STAGE_FILTER, effectiveStage } from "@/lib/match/fit"
import { createAdminClient } from "@/lib/supabase/admin"
import { loadCompanyPlanUsage } from "@/lib/plans-server"
import { UpgradeBanner } from "@/components/plans/UpgradeBanner"

type JobRow = {
  id: string
  title: string
  is_active: boolean
  created_at: string
}

type MatchRow = {
  id: string
  created_at: string
  profiles: { full_name: string | null; avatar_url?: string | null }[] | null
  jobs: { title: string | null }[] | null
  conversations: { id: string }[] | null
}

type JobSwipeRow = { job_id: string }
type CreatedRow = { created_at: string }
type JobViewRow = { job_id: string }
type PipelineRow = { pipeline_status?: string | null; is_shortlisted?: boolean | null; is_archived?: boolean }

export async function RecruiterDashboardView({ userId, fullName }: { userId: string; fullName: string | null }) {
  const supabase = await createClient()

  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30)
  const since = thirtyDaysAgo.toISOString()

  const sevenDaysAgo = new Date()
  sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7)
  const fourteenDaysAgo = new Date()
  fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 14)
  const since7 = sevenDaysAgo.toISOString()
  const since14 = fourteenDaysAgo.toISOString()

  // Wave 1: jobs + profile + match scans (head counts stay exact; pipeline capped for stages).
  const [jobsRes, matchesRes, shortlistedRes, companyRes, profileRes, pipelineRes, recentMatchesRes, matchTimelineRes, planUsage] =
    await Promise.all([
      supabase
        .from("jobs")
        .select("id, title, is_active, created_at")
        .eq("recruiter_id", userId)
        .order("created_at", { ascending: false })
        .limit(40),
      supabase.from("matches").select("id", { count: "exact", head: true }).eq("recruiter_id", userId),
      // Same people as Pipeline's Shortlisted column and tab (DEV-35): not archived, stage Shortlisted.
      supabase
        .from("matches")
        .select("id", { count: "exact", head: true })
        .eq("recruiter_id", userId)
        .not("is_archived", "is", true)
        .or(SHORTLISTED_STAGE_FILTER),
      supabase
        .from("recruiter_profiles")
        .select("logo_url, description, website_url, industry, is_approved")
        .eq("id", userId)
        .maybeSingle(),
      supabase.from("profiles").select("profile_video_url").eq("id", userId).maybeSingle(),
      supabase.from("matches").select("pipeline_status, is_shortlisted, is_archived").eq("recruiter_id", userId).limit(300),
      supabase
        .from("matches")
        .select("id, created_at, profiles!matches_student_id_fkey(full_name, avatar_url), jobs(title), conversations(id)")
        .eq("recruiter_id", userId)
        .order("created_at", { ascending: false })
        .limit(8),
      supabase.from("matches").select("created_at").eq("recruiter_id", userId).gte("created_at", since).limit(300),
      // Plan for the upgrade nudge (DEV-71). Never blocks the dashboard.
      loadCompanyPlanUsage(createAdminClient(), userId).catch(() => null),
    ])

  const jobs = (jobsRes.data || []) as JobRow[]
  const jobIds = jobs.map((j) => j.id)

  const [applicationsRes, appTimelineRes, jobViewsRes] = await Promise.all([
    jobIds.length > 0
      ? supabase.from("job_swipes").select("job_id").in("job_id", jobIds).eq("direction", "right").limit(400)
      : Promise.resolve({ data: [] as JobSwipeRow[] }),
    jobIds.length > 0
      ? supabase
          .from("job_swipes")
          .select("created_at")
          .in("job_id", jobIds)
          .eq("direction", "right")
          .gte("created_at", since)
          .limit(300)
      : Promise.resolve({ data: [] as CreatedRow[] }),
    jobIds.length > 0
      ? supabase.from("job_views").select("job_id").in("job_id", jobIds).limit(400)
      : Promise.resolve({ data: [] as JobViewRow[] }),
  ])

  const matches = matchesRes.count || 0
  const shortlisted = shortlistedRes.count || 0
  const activeJobs = jobs.filter((j) => j.is_active).length
  const applications = (applicationsRes.data || []).length
  const recentMatches = (recentMatchesRes.data || []) as MatchRow[]

  const appRows = (appTimelineRes.data || []) as CreatedRow[]
  const applications30d = appRows.length
  const inbLast7 = countCreatedBetween(appRows, since7)
  const inbPrev7 = countCreatedBetween(appRows, since14, since7)
  const wowInbound = weekOverWeekHint(inbLast7, inbPrev7)

  const perJobApps = new Map<string, number>()
  for (const row of (applicationsRes.data || []) as JobSwipeRow[]) {
    perJobApps.set(row.job_id, (perJobApps.get(row.job_id) || 0) + 1)
  }

  const perJobViews = new Map<string, number>()
  for (const row of (jobViewsRes.data || []) as JobViewRow[]) {
    perJobViews.set(row.job_id, (perJobViews.get(row.job_id) || 0) + 1)
  }

  const days = daysLastN(30)
  const matchRows = (matchTimelineRes.data || []) as CreatedRow[]

  const timeline = days.map((day) => ({
    label: shortDayLabel(day),
    applications: appRows.filter((r) => r.created_at?.slice(0, 10) === day).length,
    matches: matchRows.filter((r) => r.created_at?.slice(0, 10) === day).length,
  }))

  const jobBars = [...jobs]
    .map((j) => ({
      name: j.title.length > 24 ? `${j.title.slice(0, 24)}…` : j.title,
      applications: perJobApps.get(j.id) || 0,
    }))
    .sort((a, b) => b.applications - a.applications)
    .slice(0, 8)

  const conversionRate = applications > 0 ? Math.round((matches / applications) * 100) : 0
  const sumInb30 = timeline.reduce((a, d) => a + d.applications, 0)
  const sumMatch30 = timeline.reduce((a, d) => a + d.matches, 0)
  const chartFootnote = `Last 30 days: ${sumInb30} inbound applications · ${sumMatch30} new matches.`

  const pipeline = (pipelineRes.data || []) as PipelineRow[]
  const stageCount = (status: string) =>
    pipeline.filter((m) => !m.is_archived && effectiveStage(m) === status).length

  const completeness = recruiterCompleteness({
    logo: companyRes.data?.logo_url,
    description: companyRes.data?.description,
    website: companyRes.data?.website_url,
    industry: companyRes.data?.industry,
    video: profileRes.data?.profile_video_url,
  })

  const maxInbound = Math.max(...jobs.map((j) => perJobApps.get(j.id) || 0), 1)
  const firstName = fullName?.split(" ")[0]
  const interviewCount = stageCount("interview")

  const verified = companyRes.data?.is_approved === true
  // A brand-new company sees a short checklist instead of a wall of zeros.
  const isNew = jobs.length === 0 && matches === 0
  const steps = [
    {
      label: "Company verified",
      detail: verified ? "Students can see your jobs." : "We check every company before its jobs reach students.",
      done: verified,
      href: null,
      cta: "",
    },
    {
      label: "Complete your company page",
      detail: "Logo, about and website: students compare employers on these.",
      done: completeness.percent >= 80,
      href: "/company",
      cta: "Edit page",
    },
    {
      label: "Post your first job",
      detail: verified
        ? "Each campus's career office approves it before students see it."
        : "Saved as a draft until your company is verified, then sent for campus approval.",
      done: jobs.length > 0,
      href: "/jobs/new",
      cta: "Post a job",
    },
    {
      label: "Review candidates",
      detail: "Swipe on students for a live job to start conversations.",
      done: matches > 0,
      href: jobs.length > 0 ? "/discover" : null,
      cta: "Open Discover",
    },
  ]
  // Unverified companies can write jobs, but the job API saves them as drafts until approval.
  const focus = !verified
    ? {
        kicker: "Verification",
        title: "Your company is being verified",
        description:
          "You can write jobs now: they're saved as drafts and go live once your company is approved. A complete company page with logo, about and website speeds this up.",
        href: "/company",
        cta: "Complete company page",
      }
    : jobs.length === 0
      ? {
          kicker: "Next step",
          title: "Post a role to open Discover",
          description: "Shortlists are tied to a live job. Once a listing is up, candidates appear for that posting.",
          href: "/jobs/new",
          cta: "Post a job",
        }
      : completeness.percent < 80
        ? {
            kicker: "Company page",
            title: `Your company profile is ${completeness.percent}% complete`,
            description: "Students compare employers by logo, about, and website before they apply.",
            href: "/onboarding",
            cta: "Complete page",
          }
        : interviewCount > 0
          ? {
              kicker: "Pipeline",
              title: `${interviewCount} candidate${interviewCount === 1 ? "" : "s"} in interview`,
              description: "Keep notes and next steps on the board so nothing sits in chatting.",
              href: "/matches",
              cta: "Open pipeline",
            }
          : matches > 0
            ? {
                kicker: "Your move",
                title: `${matches} mutual match${matches === 1 ? "" : "es"} to review`,
                description: "Shortlist, propose an interview, or pass — all from Pipeline.",
                href: "/matches",
                cta: "Review pipeline",
              }
            : {
                kicker: "Source",
                title: "Shortlist from Discover",
                description: "Inbound applications are in. Swipe candidates on a live role to start conversations.",
                href: "/discover",
                cta: "Review candidates",
              }

  return (
    <div className="space-y-8">
      <DashboardPageHeader
        title={
          firstName ? (
            <>
              <span className="text-primary">{firstName}</span>
              , here’s hiring
            </>
          ) : (
            "Hiring overview"
          )
        }
        description={verified ? "Each job reaches a campus once its career office approves it." : "Finish your company page while we verify your company."}
        action={
          verified && jobs.length > 0 ? (
            <Button asChild variant="outline" className="rounded-full">
              <Link href="/jobs/new">
                New job
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          ) : undefined
        }
      />

      <DashboardFocusBanner {...focus} />

      {planUsage?.plan === "free" && !isNew ? <UpgradeBanner id="dashboard" /> : null}

      {isNew ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-labelledby="getting-started" className="rounded-2xl border border-border bg-card p-5">
            <h2 id="getting-started" className="font-heading text-lg font-semibold">
              Get started
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Your numbers show up here once students start applying.
            </p>
            <ol className="mt-4 divide-y divide-border">
              {steps.map((step, i) => (
                <li key={step.label} className="flex items-center gap-4 py-3">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold",
                      step.done ? "bg-sj-green-bg text-sj-green" : "border border-border text-muted-foreground"
                    )}
                    aria-hidden
                  >
                    {step.done ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn("text-sm font-medium", step.done && "text-muted-foreground line-through")}>{step.label}</p>
                    <p className="text-[0.8125rem] text-muted-foreground">{step.detail}</p>
                  </div>
                  {!step.done && step.href ? (
                    <Link href={step.href} className="shrink-0 text-sm font-medium text-primary hover:underline">
                      {step.cta}
                    </Link>
                  ) : null}
                  <span className="sr-only">{step.done ? "Done" : "Not done"}</span>
                </li>
              ))}
            </ol>
          </section>
          <CompletenessCard percent={completeness.percent} items={completeness.items} />
        </div>
      ) : (
        <>

      <section aria-labelledby="rec-kpi-heading">
        <h2 id="rec-kpi-heading" className="sr-only">
          Key metrics
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <DashboardKpiCard
            tone="blue"
            icon={Briefcase}
            label="Active roles"
            value={activeJobs}
            hint={`${jobs.length} posted · ${Math.max(0, jobs.length - activeJobs)} paused`}
          />
          <DashboardKpiCard
            tone="teal"
            icon={Inbox}
            label="Inbound (30d)"
            value={applications30d}
            trend={timeline.map((d) => d.applications)}
            hint={wowInbound ? `${wowInbound} · ${inbLast7} this week` : `${inbLast7} in the last 7 days`}
          />
          <DashboardKpiCard
            tone="violet"
            icon={Users}
            label="Mutual matches"
            value={matches}
            trend={timeline.map((d) => d.matches)}
            hint={applications > 0 ? `${conversionRate}% of inbound converted` : "Both sides opted in"}
          />
          <DashboardKpiCard tone="amber" icon={Star} label="Shortlisted" value={shortlisted} hint="Shortlisted on Pipeline" />
        </div>
      </section>

      <DashboardFunnel
        title="Hiring pipeline"
        stages={[
          { label: "Chatting", value: stageCount("chatting") },
          { label: "Interview", value: stageCount("interview") },
          { label: "Offer", value: stageCount("offer") },
          { label: "Hired", value: stageCount("hired") },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <DashboardPanel title="Roles" description="Views and inbound per posting." badge={`${jobs.length} jobs`}>
          {jobs.length === 0 ? (
            <DashboardEmptyState
              icon={Briefcase}
              title="No roles yet"
              description="Create a posting to start receiving inbound applications."
              primaryAction={{ href: "/jobs/new", label: "Create a job" }}
            />
          ) : (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {jobs.map((job) => {
                const inbound = perJobApps.get(job.id) || 0
                const views = perJobViews.get(job.id) || 0
                return (
                  <li key={job.id}>
                    <Link href={`/jobs/${job.id}`} className="block rounded-xl px-2 py-3 transition-colors hover:bg-sj-lav-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-heading text-sm font-medium">{job.title}</p>
                          <p className="mt-0.5 font-body text-xs text-muted-foreground">
                            {views} views · {inbound} applied · {formatDate(job.created_at)}
                          </p>
                        </div>
                        {job.is_active ? (
                          <Badge variant="success" className="shrink-0 font-normal">
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="shrink-0 font-normal">
                            Paused
                          </Badge>
                        )}
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sj-lav">
                        <div
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${Math.max(6, (inbound / maxInbound) * 100)}%` }}
                        />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </DashboardPanel>

        <DashboardPanel title="Recent matches" description="New mutual matches." badge={`${recentMatches.length}`}>
          {recentMatches.length === 0 ? (
            <DashboardEmptyState
              icon={Users}
              title="No matches yet"
              description="When a student applies and you both show interest, they appear here."
              primaryAction={{ href: "/discover", label: "Browse candidates" }}
              secondaryAction={{ href: "/matches", label: "Open pipeline" }}
            />
          ) : (
            <div className="divide-y divide-border">
              {recentMatches.map((m) => {
                const chat = conversationChatHref(m.conversations)
                const roleTitle = coalesceRelation(m.jobs)?.title || "Role"
                return (
                  <DashboardFeedRow
                    key={m.id}
                    href={chat || "/matches"}
                    image={m.profiles?.[0]?.avatar_url}
                    title={m.profiles?.[0]?.full_name || "Candidate"}
                    subtitle={roleTitle}
                    meta={formatDate(m.created_at)}
                    action={chat ? "Chat" : "Pipeline"}
                  />
                )
              })}
            </div>
          )}
        </DashboardPanel>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <RecruiterDashboardCharts
            timeline={timeline}
            jobBars={jobBars}
            conversionRate={conversionRate}
            footnote={chartFootnote}
          />
        </div>
        <CompletenessCard percent={completeness.percent} items={completeness.items} />
      </div>
        </>
      )}
    </div>
  )
}
