import { redirect } from "next/navigation"
import { Globe } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { belongsToCampus, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { deadlineLabel, deadlinePassed, deadlineSoon, formatDeadline } from "@/lib/jobs/deadline"
import { normalizeExternalUrl } from "@/lib/db-errors"
import { isTestListing } from "@/lib/admin/flags"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { OpportunityViewTracker } from "@/components/opportunities/OpportunityViewTracker"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { humanLabel } from "@/lib/status-label"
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

  const { university: studentUniversity, isAlumni } = await readStudentCampusMembership(supabase, user)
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
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader
        title="Career center"
        description="Study abroad, exchange, dual degrees, and scholarships. Visa guidance is linked on each listing."
      />
      <CareerCenterTabs alumni={isAlumni} />
      <FilterPills
        label="Opportunity type"
        current={current}
        items={[
          { id: "all", label: "All", href: "/opportunities" },
          ...Object.entries(KIND_LABEL).map(([id, label]) => ({ id, label, href: `/opportunities?kind=${id}` })),
        ]}
      />
      <OpportunityViewTracker ids={rows.map((row) => row.id)} />
      {!rows.length ? (
        <DashboardEmptyState
          icon={Globe}
          title="Nothing listed yet"
          description="When the career office adds a program, it will show up in this list."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {rows.map((row) => {
            // Old rows were saved without https and opened as broken dashboard paths.
            const applyUrl = normalizeExternalUrl(row.apply_url)
            const visaUrl = normalizeExternalUrl(row.visa_url)
            const closed = deadlinePassed(row.deadline)
            const soon = deadlineSoon(row.deadline, 7)
            const date = formatDeadline(row.deadline)
            return (
              <li
                key={row.id}
                className={cn("flex flex-col gap-3 rounded-2xl border border-sj-line p-5", closed ? "bg-sj-stone" : "bg-white")}
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[0.8125rem] font-medium text-sj-muted">
                    {[KIND_LABEL[row.kind] || humanLabel(row.kind), row.country].filter(Boolean).join(" · ")}
                  </p>
                  <Badge variant={closed ? "outline" : soon ? "warning" : "success"} className="shrink-0">
                    {closed ? "Closed" : soon ? deadlineLabel(row.deadline) : date ? `Open until ${date}` : "Open"}
                  </Badge>
                </div>
                <div>
                  <h2 className={cn("font-heading text-base font-semibold", closed ? "text-sj-muted" : "text-sj-ink")}>{row.title}</h2>
                  {row.organization ? <p className="text-[0.8125rem] text-sj-muted">{row.organization}</p> : null}
                </div>
                {row.summary ? <p className="text-sm leading-relaxed text-sj-ink-2">{row.summary}</p> : null}
                {row.eligibility ? <p className="text-[0.8125rem] text-sj-muted">Eligibility: {row.eligibility}</p> : null}
                {(!closed && applyUrl) || visaUrl ? (
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    {!closed && applyUrl ? (
                      <Button asChild size="sm" className="rounded-full">
                        <a href={applyUrl} target="_blank" rel="noreferrer" aria-label={`Apply to ${row.title} (opens a new tab)`}>
                          Apply
                        </a>
                      </Button>
                    ) : null}
                    {visaUrl ? (
                      <Button asChild size="sm" variant="ghost" className="rounded-full">
                        <a href={visaUrl} target="_blank" rel="noreferrer">
                          Visa information
                        </a>
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
