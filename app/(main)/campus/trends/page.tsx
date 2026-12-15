import { campusReportData } from "@/lib/campus/page-data"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { BreakdownList } from "@/components/campus/BreakdownList"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { fmtSourced } from "@/lib/campus/format"

export default async function CampusTrendsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams)
  const seniors = snapshot.engagement.byYear[0]
  const projected = snapshot.kpis.placementRate.value

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="overview"
      title="Comparisons and trends"
      description="Year-over-year and cohort views. Peer benchmarks stay anonymous and only unlock after enough partner campuses share first-destination files."
    >
      <DashboardPanel title="This year’s seniors — projected placement">
        <p className="text-[2.4rem] font-semibold tabular-nums tracking-[-0.04em]">{fmtSourced(snapshot.kpis.placementRate, "pct")}</p>
        <p className="mt-2 max-w-xl text-[0.875rem] text-muted-foreground">
          Forecast is the current employed + grad-school rate for the visible class ({seniors?.label || "current cohort"}).
          A proper projection needs two prior first-destination files; we will not invent a confidence interval without them.
        </p>
      </DashboardPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownList title="Internal college / department mix" description="Share of registered students." rows={snapshot.engagement.byCollege} />
        <BreakdownList title="Cohort sizes by class year" rows={snapshot.engagement.byYear} />
      </div>
      <DashboardPanel title="Peer institution benchmarks">
        <p className="text-[0.875rem] text-muted-foreground">
          Anonymized peer placement and engagement bands appear once three or more campuses contribute survey files.
          Until then this tile stays empty on purpose.
        </p>
      </DashboardPanel>
      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownList title="Trending industries (right swipes)" rows={snapshot.swipeSignals.trendingIndustries} />
        <BreakdownList
          title="Mismatch: intent vs. postings"
          rows={snapshot.swipeSignals.wantVsHave.map((row) => ({
            label: row.category,
            value: row.studentInterest - row.openJobs,
          }))}
        />
      </div>
      <DashboardPanel title="Year-over-year placement">
        {snapshot.outcomes.cohorts.length ? (
          <ul className="space-y-2 text-[0.875rem]">
            {snapshot.outcomes.cohorts.map((row) => (
              <li key={row.year}>
                Class of {row.year}: {row.n ? Math.round((row.placed / row.n) * 100) : 0}% placed or in school ({row.placed}/{row.n})
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">
            Year-over-year placement needs first-destination rows with a cohort year. This year’s live rate is{" "}
            {projected == null ? "not available yet" : `${projected}%`}.
          </p>
        )}
      </DashboardPanel>
    </CampusFrame>
  )
}
