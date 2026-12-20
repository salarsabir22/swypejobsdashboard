import { campusReportData } from "@/lib/campus/page-data"
import { writeCampusAudit } from "@/lib/campus/access"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { BreakdownList } from "@/components/campus/BreakdownList"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { fmtSourced } from "@/lib/campus/format"
import { fmtSmallCell, SMALL_CELL } from "@/lib/campus/privacy"

export default async function CampusEquityPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams, "view_equity")
  await writeCampusAudit(snapshot.access.userId, "view_equity", "campus_demographics", snapshot.access.university || "all", {
    university: snapshot.access.university || null,
  })

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="equity"
      title="Fair access"
      description={`Only counts students who chose to share this data. Groups smaller than ${SMALL_CELL} are hidden. Every view is logged.`}
    >
      {!snapshot.equity.available ? (
        <DashboardPanel title="No shared data yet">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Gender, first-generation, international, disability and need-based aid numbers show here once students (or
            the registrar, with their consent) share them. Do not upload this data without a lawful basis.
          </p>
        </DashboardPanel>
      ) : (
        <>
          <DashboardPanel title="Who this covers" badge={`${fmtSmallCell(snapshot.equity.consented)} students`}>
            <p className="text-[0.875rem] text-muted-foreground">
              Any group smaller than {SMALL_CELL} is folded into “Other groups” or hidden, so no student can be singled out.
            </p>
          </DashboardPanel>
          <div className="grid gap-4 lg:grid-cols-2">
            <BreakdownList title="Gender" rows={snapshot.equity.byGender} />
            <BreakdownList title="Disability" rows={snapshot.equity.byDisability} />
            <BreakdownList title="Need-based aid" rows={snapshot.equity.byIncome} />
          </div>
          <DashboardPanel title="First-generation students placed" badge={fmtSourced(snapshot.equity.firstGenPlacement, "pct")}>
            <p className="text-[0.875rem] text-muted-foreground">
              {fmtSmallCell(snapshot.equity.disability)} disclosed a disability · {fmtSmallCell(snapshot.equity.pell)} on need-based aid ·
              counted at graduation.
            </p>
          </DashboardPanel>
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="International students">
          <p className="text-[0.875rem] leading-relaxed">
            {fmtSmallCell(snapshot.equity.international.n)} international students shared their data ·{" "}
            {snapshot.equity.international.sponsorshipJobs} jobs mentioning visa sponsorship.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Transfer students">
          <p className="text-[0.875rem]">{fmtSmallCell(snapshot.equity.transfer)} transfer students shared their data.</p>
        </DashboardPanel>
      </div>
      {snapshot.equity.gaps.length ? (
        <DashboardPanel title="Gaps to watch" description="Placement differences of 10 points or more.">
          <ul className="space-y-2 text-[0.875rem]">
            {snapshot.equity.gaps.map((g) => (
              <li key={g.label}>
                <span className="font-semibold">{g.label.replace("Pell / low-income", "Need-based aid").replace("First-gen vs. continuing-gen placement", "First-generation vs. other students")}</span>: {g.delta}
              </li>
            ))}
          </ul>
        </DashboardPanel>
      ) : null}
    </CampusFrame>
  )
}
