import { activityLabel } from "@/lib/campus/activity-log"
import { campusReportData } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { campusQueryHref, campusReportCards } from "@/lib/campus/reports"
import { createClient } from "@/lib/supabase/server"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { CampusExportButtons } from "@/components/campus/CampusExportButtons"
import { ExportCsvButton, SavedViewForm } from "@/components/campus/CampusActions"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { Button } from "@/components/ui/button"
import { AlertTriangle, Briefcase, Building2, Download, LineChart, Send, Users } from "lucide-react"
import Link from "next/link"
import { formatPkDateTime } from "@/lib/datetime"

const ICONS = {
  jobs: Briefcase,
  engagement: Users,
  employers: Building2,
  applications: Send,
  placement: LineChart,
  departments: AlertTriangle,
} as const

const TONES = {
  jobs: "violet",
  engagement: "teal",
  employers: "blue",
  applications: "teal",
  placement: "blue",
  departments: "amber",
} as const

/** Readable page name for a saved view, instead of the raw path. */
function pageNameFor(path: string) {
  const segment = path.split(/[?#]/)[0].split("/").filter(Boolean)[1] || "home"
  return segment.replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())
}

export default async function CampusReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams, "view_reports")
  const supabase = await createClient()
  const [{ data: audits }, { data: views }] = await Promise.all([
    supabase.from("campus_audit_log").select("action, entity, created_at").order("created_at", { ascending: false }).limit(12),
    supabase.from("campus_saved_views").select("name, path, filters").eq("user_id", snapshot.access.userId).order("created_at", { ascending: false }).limit(50),
  ])
  // The table also stores groups and partnership records; those paths aren't pages and
  // opened a bare 404. Only real saved views (plain filters, a campus page path) are listed.
  const savedViews = ((views || []) as { name: string; path: string; filters: unknown }[])
    .filter((view) => {
      const filters = view.filters as { type?: unknown } | null
      return view.path.startsWith("/campus") && !(filters && typeof filters === "object" && "type" in filters)
    })
    .slice(0, 12)
  const year = new Date().getFullYear()
  const reportHref = (template: "hec" | "nbeac", format: "pdf" | "xls") =>
    `/api/reports/accreditation?template=${template}&format=${format}&year=${year}`
  const canExport = canCampus(snapshot.access, "export")
  const cards = campusReportCards(snapshot)
  const period = snapshot.period
  const uni = snapshot.access.university

  const nace = snapshot.outcomes.slices.map((s) => ({
    checkpoint: s.checkpoint,
    employed: s.employed,
    grad_school: s.gradSchool,
    still_seeking: s.stillSeeking,
    not_seeking: s.notSeeking,
    unknown: s.unknown,
    n: s.n,
    source: s.source,
  }))

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="overview"
      title="Reports"
      description={`Download every CDC report for ${snapshot.period.label.toLowerCase()}, or open one report and export just that file. Overview packages all six reports in one CSV, Excel, or PDF.`}
    >
      {canExport ? (
        <DashboardPanel
          title="Download all reports"
          description="One-click overview of job posts, engagement, employers, applications, placement, and at-risk departments."
        >
          <CampusExportButtons dataset="overview" campus={uni} period={period} />
        </DashboardPanel>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <DashboardKpiCard
            key={card.id}
            icon={ICONS[card.id]}
            label={card.title}
            value={card.value}
            hint={card.description}
            tone={TONES[card.id]}
            footer={
              <div className="space-y-3">
                <p className="text-[0.8125rem] text-muted-foreground">{card.hint}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button asChild size="sm" variant="ghost" className="h-8 rounded-full px-3 text-[12px]">
                    <Link prefetch={false} href={campusQueryHref(card.href, snapshot)}>Open report</Link>
                  </Button>
                  {canExport ? <CampusExportButtons dataset={card.dataset} campus={uni} period={period} compact /> : null}
                </div>
              </div>
            }
          />
        ))}
      </div>

      <DashboardPanel title="First-destination export (HEC reporting)">
        <p className="mb-4 text-[0.875rem] text-muted-foreground">
          Standard checkpoints: graduation, 3 / 6 / 12 months. Statuses: employed, continuing education, still seeking, not seeking.
        </p>
        <ExportCsvButton filename="nace-first-destination.csv" rows={nace} />
      </DashboardPanel>
      <DashboardPanel title={`HEC placement and NBEAC outcomes · class of ${year}`}>
        <p className="mb-4 text-[0.875rem] text-muted-foreground">
          Cohort is everyone with graduation year {year}
          {snapshot.access.university ? ` at ${snapshot.access.university}` : ""}. Placement rates use the alumni career survey and are
          labeled self-reported. Excel includes every respondent; the PDF is the summary.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={reportHref("hec", "xls")}>
              <Download className="h-3.5 w-3.5" />
              HEC Excel
            </a>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={reportHref("hec", "pdf")}>
              <Download className="h-3.5 w-3.5" />
              HEC PDF
            </a>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={reportHref("nbeac", "xls")}>
              <Download className="h-3.5 w-3.5" />
              NBEAC Excel
            </a>
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-full">
            <a href={reportHref("nbeac", "pdf")}>
              <Download className="h-3.5 w-3.5" />
              NBEAC PDF
            </a>
          </Button>
        </div>
      </DashboardPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="Saved views">
          <p className="mb-3 text-[0.875rem] text-muted-foreground">Directors, advisors, and deans keep their own views.</p>
          {savedViews.length ? (
            <ul className="mb-3 space-y-1 text-[0.875rem]">
              {savedViews.map((view) => (
                <li key={`${view.name}-${view.path}`}>
                  <Link href={view.path} className="text-primary hover:underline">
                    {view.name}
                  </Link>
                  <span className="text-muted-foreground"> · {pageNameFor(view.path)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {canCampus(snapshot.access, "mutate") ? <SavedViewForm path="/campus/reports" /> : null}
        </DashboardPanel>
        <DashboardPanel title="Audit log">
          {(audits || []).length ? (
            <ul className="space-y-1 text-[0.875rem]">
              {audits!.map((row, i) => (
                <li key={`${row.created_at}-${i}`}>
                  {activityLabel(row.action)} · {formatPkDateTime(row.created_at)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[0.875rem] text-muted-foreground">Equity views and staff actions show up here once the audit table is live.</p>
          )}
        </DashboardPanel>
      </div>
    </CampusFrame>
  )
}
