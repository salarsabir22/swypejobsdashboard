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
      title="Fair access"
      description="Consent-based: only records students agreed to share (PECA 2016; draft Personal Data Protection Bill). Groups under 5 are hidden. Views of this page are written to the campus activity log."
    >
      {!snapshot.equity.available ? (
        <DashboardPanel title="Consent required">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Gender, first-generation, international, disability, and need-based aid stay hidden until students (or
            the registrar) share them with consent. Do not upload those fields without a lawful basis.
          </p>
        </DashboardPanel>
      ) : (
        <>
          <DashboardPanel title="Consented records" badge={`${snapshot.equity.consented} students`}>
            <p className="text-[0.875rem] text-muted-foreground">
              Any group smaller than {SMALL_CELL} is folded into “Other groups” or hidden, so no student can be singled out.
            </p>
          </DashboardPanel>
          <div className="grid gap-4 lg:grid-cols-2">
            <BreakdownList title="Gender" rows={snapshot.equity.byGender} />
            <BreakdownList title="Disability disclosure" rows={snapshot.equity.byDisability} />
            <BreakdownList title="Need-based aid / low-income" rows={snapshot.equity.byIncome} />
          </div>
          <DashboardPanel title="First-gen placement" badge={fmtSourced(snapshot.equity.firstGenPlacement, "pct")}>
            <p className="text-[0.875rem] text-muted-foreground">
              {fmtSmallCell(snapshot.equity.disability)} disclosed a disability · {fmtSmallCell(snapshot.equity.pell)} on need-based aid ·
              graduation checkpoint only.
            </p>
          </DashboardPanel>
        </>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <DashboardPanel title="International students">
          <p className="text-[0.875rem] leading-relaxed">
            {fmtSmallCell(snapshot.equity.international.n)} consented international students ·{" "}
            {snapshot.equity.international.sponsorshipJobs} jobs mentioning visa sponsorship.
          </p>
        </DashboardPanel>
        <DashboardPanel title="Transfer students">
          <p className="text-[0.875rem]">{fmtSmallCell(snapshot.equity.transfer)} transfer students in the consented file.</p>
        </DashboardPanel>
      </div>
      {snapshot.equity.gaps.length ? (
        <DashboardPanel title="Gap flags">
          <ul className="space-y-2 text-[0.875rem]">
            {snapshot.equity.gaps.map((g) => (
              <li key={g.label}>
                {g.label}: {g.delta}
              </li>
            ))}
          </ul>
        </DashboardPanel>
      ) : null}
    </CampusFrame>
  )
}
