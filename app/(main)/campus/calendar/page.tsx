import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { calendarWindow, loadCampusCalendar } from "@/lib/campus/calendar"
import { createAdminClient } from "@/lib/supabase/admin"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { UnifiedCalendar } from "@/components/campus/UnifiedCalendar"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"

export default async function CampusCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; month?: string }>
}) {
  const { snapshot, params } = await loadCampusPage(searchParams, "view_home")
  const university = snapshot.access.university || snapshot.attention[0]?.university || ""
  const { from, to, monthKey } = calendarWindow(params.month)
  const canEvents = canCampus(snapshot.access, "view_events")
  const canAdvising = canCampus(snapshot.access, "view_advising")

  const items = university
    ? (await loadCampusCalendar(createAdminClient(), university, from, to)).filter((item) =>
        item.kind === "event" ? canEvents : canAdvising
      )
    : []

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Calendar"
      description="Every workshop, career fair, advising session, and employer interview for your campus in one place."
    >
      <DashboardPanel title="Campus calendar" description="Pick a day to see its agenda. Use the toggles to show or hide each type.">
        <UnifiedCalendar
          items={items}
          monthKey={monthKey}
          basePath="/campus/calendar"
          extraQuery={params.campus ? `campus=${encodeURIComponent(params.campus)}` : ""}
        />
      </DashboardPanel>
    </CampusFrame>
  )
}
