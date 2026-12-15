import Link from "next/link"
import { AlertTriangle, Send, Users } from "lucide-react"
import { campusReportData } from "@/lib/campus/page-data"
import { campusQueryHref } from "@/lib/campus/reports"
import { AttentionStudentList } from "@/components/campus/AttentionStudentList"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const KPI_LINK =
  "block rounded-2xl transition-shadow hover:shadow-[0_6px_20px_rgba(16,24,40,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"

export default async function CampusDepartmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams, "view_reports")
  const rows = snapshot.engagement.atRiskDepartments
  const zeroActivity = snapshot.engagement.zeroActivity
  const noApps = rows.filter((row) => row.applications === 0).length
  const actionsHref = campusQueryHref("/campus/actions?segment=zero", snapshot)

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="departments"
      title="At-risk departments"
      description={`Programmes with no applications or low student activity for ${snapshot.period.label.toLowerCase()}. Open a student profile to follow up.`}
    >
      {/* Each count jumps to the rows behind it, so the number is never a dead end. */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link href="#flagged" className={KPI_LINK} aria-label={`Flagged programmes: ${rows.length}. Show which`}>
          <DashboardKpiCard icon={AlertTriangle} label="Flagged programmes" value={rows.length} tone="amber" hint="See which programmes ↓" />
        </Link>
        <Link href="#flagged" className={KPI_LINK} aria-label={`Programmes with no applications: ${noApps}. Show which`}>
          <DashboardKpiCard icon={Send} label="No applications" value={noApps} hint={`${snapshot.period.shortLabel} · see which ↓`} />
        </Link>
        <Link href="#zero-activity" className={KPI_LINK} aria-label={`Students with zero activity: ${snapshot.engagement.zeroActivityTotal}. Show who`}>
          <DashboardKpiCard
            icon={Users}
            label="Students with zero activity"
            value={snapshot.engagement.zeroActivityTotal}
            tone="teal"
            hint="See who ↓ · open a profile to follow up"
          />
        </Link>
      </div>

      <div id="zero-activity" className="scroll-mt-24" />
      <DashboardPanel
        title="Students with zero activity"
        description="Registered students with no swipes in this campus. CDC staff can open each profile."
        action={
          zeroActivity.length ? (
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <Link href={actionsHref}>Message segment</Link>
            </Button>
          ) : null
        }
      >
        <AttentionStudentList
          students={zeroActivity}
          empty={`No zero-activity students for ${snapshot.period.label.toLowerCase()}.`}
        />
      </DashboardPanel>

      <div id="flagged" className="scroll-mt-24" />
      <DashboardPanel title="Low-activity alerts" description="Departments with at least two students and either no applications or a low activity rate.">
        {rows.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Department / programme</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Active</TableHead>
                <TableHead>Applications</TableHead>
                <TableHead>Alert</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.department} className={row.applications === 0 ? "bg-sj-amber-bg/50" : undefined}>
                  <TableCell className="font-medium">{row.department}</TableCell>
                  <TableCell className="tabular-nums">{row.students}</TableCell>
                  <TableCell className="tabular-nums">{row.activeMonth}</TableCell>
                  <TableCell className="tabular-nums">{row.applications}</TableCell>
                  <TableCell>{row.reason}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-[0.875rem] text-muted-foreground">
            No programme is flagged for {snapshot.period.label.toLowerCase()}. Activity and applications are spread across departments.
          </p>
        )}
      </DashboardPanel>
    </CampusFrame>
  )
}
