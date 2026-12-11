/** Shared by the calendar loader (server) and UnifiedCalendar (client). */

export type CalendarItemKind = "event" | "advising" | "interview"

export type CalendarItem = {
  id: string
  kind: CalendarItemKind
  /** Event kind (workshop, career_fair…), appointment topic, or interview format. */
  subtype: string | null
  title: string
  subtitle: string | null
  start: string
  end: string | null
  status: string | null
  location: string | null
  href: string | null
}

export const CALENDAR_KIND_LABEL: Record<CalendarItemKind, string> = {
  event: "Events & workshops",
  advising: "Advising",
  interview: "Interviews",
}
