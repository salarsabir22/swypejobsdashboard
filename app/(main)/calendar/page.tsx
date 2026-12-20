import { redirect } from "next/navigation"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { readStudentCampusMembership } from "@/lib/campus/student-campus"
import { calendarWindow, loadStudentCalendar } from "@/lib/campus/calendar"
import { createAdminClient } from "@/lib/supabase/admin"
import { UnifiedCalendar } from "@/components/campus/UnifiedCalendar"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"

export default async function StudentCalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/calendar")
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "student") redirect("/dashboard")

  const params = await searchParams
  const { from, to, monthKey } = calendarWindow(params.month)
  const membership = await readStudentCampusMembership(supabase, user)
  const items = await loadStudentCalendar(createAdminClient(), {
    userId: user.id,
    university: membership.campusConnected ? membership.university : null,
    isAlumni: membership.isAlumni,
    from,
    to,
  })

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <DashboardPageHeader
        title="Career center"
        description="Workshops and career fairs from your career office, your advising sessions, and employer interviews — all in one view."
      />
      <CareerCenterTabs alumni={membership.isAlumni} />
      <UnifiedCalendar items={items} monthKey={monthKey} basePath="/calendar" />
    </div>
  )
}
