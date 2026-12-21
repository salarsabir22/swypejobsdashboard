import Link from "next/link"
import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { AppointmentDesk } from "@/components/campus/AppointmentDesk"
import { InterviewsTodayPanel } from "@/components/campus/InterviewsTodayPanel"
import { AdvisingCalendarConnect } from "@/components/campus/AdvisingCalendarConnect"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { Button } from "@/components/ui/button"
import { campusQueryHref } from "@/lib/campus/reports"
import { googleCalendarNotice } from "@/lib/hiring/google-connect"

export default async function CampusAppointmentsPage({ searchParams }: { searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; calendar?: string }> }) {
  const { snapshot } = await loadCampusPage(searchParams, "view_advising")
  // Back from "Connect Google Calendar" (DEV-29): say how it went.
  const calendarNotice = googleCalendarNotice((await searchParams).calendar)
  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Advising"
      description="Sessions students booked with your team, and who has an employer interview today."
      actions={
        <Button asChild variant="outline" className="h-11 rounded-full sm:h-10">
          <Link href={campusQueryHref("/campus/services", snapshot)}>Mentors and surveys</Link>
        </Button>
      }
    >
      {calendarNotice ? (
        <p role="status" className={calendarNotice.tone === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {calendarNotice.text}
        </p>
      ) : null}
      <DashboardPanel title="Sessions">
        <AppointmentDesk canMutate={canCampus(snapshot.access, "mutate")} />
      </DashboardPanel>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <DashboardPanel title="Interviews today">
          <InterviewsTodayPanel />
        </DashboardPanel>
        <DashboardPanel title="Your hours" description="Students can only book times you are free in Google Calendar.">
          <AdvisingCalendarConnect />
        </DashboardPanel>
      </div>
    </CampusFrame>
  )
}
