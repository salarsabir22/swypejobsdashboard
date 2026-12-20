import Link from "next/link"
import { redirect } from "next/navigation"
import { Globe } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { belongsToCampus, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { deadlineLabel, deadlinePassed } from "@/lib/jobs/deadline"
import { normalizeExternalUrl } from "@/lib/db-errors"
import { isTestListing } from "@/lib/admin/flags"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { OpportunityViewTracker } from "@/components/opportunities/OpportunityViewTracker"
import { StatusBadge } from "@/components/ui/status-badge"
import { cn } from "@/lib/utils"

const KIND_LABEL: Record<string, string> = {
  study_abroad: "Study abroad",
  exchange: "Exchange",
  dual_degree: "Dual degree",
  scholarship: "Scholarship",
}

type OpportunityRow = {
  id: string
  kind: string
  title: string
  country: string | null
  organization: string | null
  summary: string | null
  eligibility: string | null
  visa_url: string | null
  apply_url: string | null
  deadline: string | null
  university?: string | null
}

const OPPORTUNITY_FIELDS =
  "id, kind, title, country, organization, summary, eligibility, visa_url, apply_url, deadline"

export default async function OpportunitiesPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/opportunities")

  const { university: studentUniversity } = await readStudentCampusMembership(supabase, user)
  const withCampus = await supabase
    .from("international_opportunities")
    .select(`${OPPORTUNITY_FIELDS}, university`)
    .eq("is_active", true)
    .order("deadline", { ascending: true })
    .limit(60)
  const listed = withCampus.error
    ? await supabase
        .from("international_opportunities")
        .select(OPPORTUNITY_FIELDS)
        .eq("is_active", true)
        .order("deadline", { ascending: true })
        .limit(60)
    : withCampus
  const current = kind || "all"
  const rows = (listed.error ? [] : ((listed.data || []) as OpportunityRow[])).filter((row) => {
    if (current !== "all" && row.kind !== current) return false
    // Test listings stay off the student page until they're cleaned up.
    if (isTestListing(`${row.title} ${row.organization || ""} ${row.summary || ""}`)) return false
    return belongsToCampus(row.university, studentUniversity)
  })

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <DashboardPageHeader
        title="Career center"
        description="Study abroad, exchange, dual degrees, and scholarships. Visa guidance is linked on each listing."
      />
      <CareerCenterTabs />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Opportunity type">
        {[["all", "All"], ...Object.entries(KIND_LABEL)].map(([id, label]) => {
          const active = current === id
          return (
            <Link
              key={id}
              href={id === "all" ? "/opportunities" : `/opportunities?kind=${id}`}
              role="tab"
              aria-selected={active}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium",
                active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-sj-lav-2"
              )}
            >
              {label}
            </Link>
          )
        })}
      </div>
      <OpportunityViewTracker ids={rows.map((row) => row.id)} />
      {!rows.length ? (
        <DashboardEmptyState
          icon={Globe}
          title="Nothing listed yet"
          description="When the career office adds a program, it will show up in this list."
        />
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            // Old rows were saved without https and opened as broken dashboard paths.
            const applyUrl = normalizeExternalUrl(row.apply_url)
            const visaUrl = normalizeExternalUrl(row.visa_url)
            const closed = deadlinePassed(row.deadline)
            return (
            <li key={row.id} className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge value={row.kind} />
                {row.country ? <span className="text-sm text-muted-foreground">{row.country}</span> : null}
              </div>
              <h2 className="font-heading text-lg font-semibold">{row.title}</h2>
              {row.organization ? <p className="text-sm text-muted-foreground">{row.organization}</p> : null}
              {row.summary ? <p className="text-sm leading-relaxed">{row.summary}</p> : null}
              {row.eligibility ? <p className="text-sm text-muted-foreground">Eligibility: {row.eligibility}</p> : null}
              <p className="text-sm text-muted-foreground">{deadlineLabel(row.deadline) || "No deadline"}</p>
              <div className="flex flex-wrap gap-3 text-sm">
                {closed ? (
                  <span className="text-muted-foreground">Applications closed</span>
                ) : applyUrl ? (
                  <a className="font-medium text-primary hover:underline" href={applyUrl} target="_blank" rel="noreferrer">
                    Apply
                  </a>
                ) : null}
                {visaUrl ? (
                  <a className="font-medium text-primary hover:underline" href={visaUrl} target="_blank" rel="noreferrer">
                    Visa information
                  </a>
                ) : null}
              </div>
            </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
