import { campusReportData } from "@/lib/campus/page-data"
import { AttentionStudentList } from "@/components/campus/AttentionStudentList"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { BreakdownList } from "@/components/campus/BreakdownList"
import { DashboardFunnel } from "@/components/dashboard/DashboardFunnel"
import { DashboardKpiCard } from "@/components/dashboard/DashboardKpiCard"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { fmtSourced } from "@/lib/campus/format"
import { FileText, Sparkles, UserCheck, Users } from "lucide-react"

export default async function CampusEngagementPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string }>
}) {
  const snapshot = await campusReportData(searchParams)

  return (
    <CampusFrame
      snapshot={snapshot}
      showSources
      exportDataset="engagement"
      title="Student engagement"
      description={`Who is on the platform, who is complete, and where the class drops off between signup and offer · ${snapshot.period.label.toLowerCase()}.`}
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashboardKpiCard icon={Users} label="Registered" value={snapshot.engagement.registered} hint="Current students, alumni not included" />
        <DashboardKpiCard icon={UserCheck} label="Active this week" value={snapshot.engagement.activeWeek} hint={`Swiped or applied · ${snapshot.period.label.toLowerCase()}: ${snapshot.engagement.activeMonth}`} tone="teal" />
        <DashboardKpiCard icon={Sparkles} label="Inactive" value={snapshot.engagement.inactive} hint={`No swipe or application · ${snapshot.period.label.toLowerCase()}`} tone="amber" />
        <DashboardKpiCard icon={FileText} label="Profile complete" value={fmtSourced(snapshot.engagement.profileComplete, "pct")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <DashboardKpiCard icon={FileText} label="Resume uploaded" value={fmtSourced(snapshot.engagement.resumeUploaded, "pct")} />
        <DashboardKpiCard icon={Sparkles} label="Skills filled" value={fmtSourced(snapshot.engagement.skillsFilled, "pct")} tone="teal" />
        <DashboardKpiCard
          icon={Users}
          label="Activity per student"
          value={`${snapshot.engagement.swipesPerStudent} swipes`}
          hint={`${snapshot.engagement.appsPerStudent} apps · ${snapshot.engagement.interviewsPerStudent} interviews`}
        />
      </div>
      <DashboardFunnel title="Drop-off since signup, all dates" stages={snapshot.engagement.funnel} />
      <div className="grid gap-4 lg:grid-cols-3">
        <BreakdownList title="Registered by class year" rows={snapshot.engagement.byYear} />
        <BreakdownList title="Registered by major" rows={snapshot.engagement.byMajor} />
        <BreakdownList title="Registered by college" rows={snapshot.engagement.byCollege} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <BreakdownList title="Active this month by class year" rows={snapshot.engagement.activeByYear} />
        <BreakdownList title="Active this month by major" rows={snapshot.engagement.activeByMajor} />
        <BreakdownList title="Active this month by college" rows={snapshot.engagement.activeByCollege} />
      </div>
      <DashboardPanel title="Zero-activity outreach list" description="Registered students with no swipes. Open a profile to follow up.">
        <AttentionStudentList
          students={snapshot.engagement.zeroActivity}
          empty="Everyone in this campus has at least one swipe."
        />
      </DashboardPanel>
      <DashboardPanel title="Career office feature usage" description="RSVPs, advisor bookings, resume reviews.">
        <p className="text-[0.875rem] text-muted-foreground">
          {snapshot.engagement.rsvps} RSVPs · {snapshot.engagement.appointments} advisor bookings · {snapshot.engagement.resumeReviews} resume reviews
        </p>
      </DashboardPanel>
    </CampusFrame>
  )
}
