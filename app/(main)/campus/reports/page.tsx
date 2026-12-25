import { activityLabel } from "@/lib/campus/activity-log"
import { campusReportData } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { campusQueryHref, campusReportCards } from "@/lib/campus/reports"
import { createClient } from "@/lib/supabase/server"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { HiringFunnel } from "@/components/campus/HiringFunnel"
import { fmtSmallCell, SMALL_CELL } from "@/lib/campus/privacy"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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

  const { engagement } = snapshot
  const step = (label: string) => engagement.funnel.find((row) => row.label === label)?.value ?? 0
  const funnel = [
    { label: "Signed up", value: step("Signup") },
    { label: "Finished profile", value: step("Profile") },
    { label: "First swipe", value: step("First swipe") },
    { label: "Applied", value: step("Application") },
    { label: "Interviewed", value: step("Interview") },
    { label: "Got an offer", value: step("Offer") },
    { label: "Hired", value: engagement.hiredRegistered ?? 0 },
  ]
  const programmes = engagement.byProgramme || []
  const shownProgrammes = programmes.filter((row) => row.students >= SMALL_CELL).slice(0, 12)

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="overview"
      title="Reports"
      description={`Download every CDC report for ${snapshot.period.label.toLowerCase()}, or open one report and export just that file. Overview packages all six reports in one Excel or PDF file, or a zip of CSV files with one per table.`}
    >
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <DashboardPanel title="From sign-up to hire" description="Students registered at your campus, all time. Each student counts once per step.">
            <HiringFunnel steps={funnel} />
          </DashboardPanel>

          <section className="overflow-hidden rounded-2xl border border-sj-line bg-white" aria-labelledby="by-programme">
            <h2 id="by-programme" className="border-b border-sj-line px-5 py-4 font-heading text-lg font-semibold">
              By programme
            </h2>
            {shownProgrammes.length ? (
              <Table className="max-md:min-w-0 max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
                <TableHeader>
                  <TableRow>
                    <TableHead>Programme</TableHead>
                    <TableHead className="text-right">Students</TableHead>
                    <TableHead className="text-right">Active</TableHead>
                    <TableHead className="text-right">Applied</TableHead>
                    <TableHead className="text-right">Hired</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shownProgrammes.map((row) => (
                    <TableRow key={row.programme}>
                      <TableCell className="font-medium text-sj-ink">{row.programme}</TableCell>
                      {[row.students, row.active, row.applied, row.hired].map((n, i) => (
                        <TableCell key={i} className="text-right tabular-nums text-sj-ink-2">
                          {fmtSmallCell(n)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="px-5 py-4 text-sm text-sj-muted">
                No programme has {SMALL_CELL} or more students yet.
              </p>
            )}
            {programmes.length > shownProgrammes.length && shownProgrammes.length ? (
              <p className="border-t border-sj-line px-5 py-3 text-[0.8125rem] text-sj-muted">
                Showing {shownProgrammes.length} of {programmes.length} programmes. Programmes with fewer than {SMALL_CELL} students are left out.
              </p>
            ) : null}
          </section>
        </div>

        <aside className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="how-we-count">
          <h2 id="how-we-count" className="font-heading text-base font-semibold">
            How we count
          </h2>
          <dl className="mt-3 space-y-3 text-sm">
            {[
              ["Finished profile", "University, degree, a CV and at least 3 skills."],
              ["Active", `Swiped, saved or applied. Range: ${period.label.toLowerCase()}.`],
              ["Applied", `In the funnel, any application ever. By programme, range: ${period.label.toLowerCase()}.`],
              ["Got an offer", "An employer moved the student to Offer or Hired."],
              ["Hired", "An employer marked the student as hired, all time. Survey answers aren’t included."],
              ["Small numbers", `Counts under ${SMALL_CELL} show as “<${SMALL_CELL}” so no student can be picked out.`],
            ].map(([term, meaning]) => (
              <div key={term}>
                <dt className="font-semibold text-sj-ink">{term}</dt>
                <dd className="text-sj-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
        </aside>
      </div>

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
