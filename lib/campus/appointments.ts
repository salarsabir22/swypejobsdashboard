const NOTE_SEP = " — "

export const APPOINTMENT_TOPICS = [
  "Resume review",
  "1:1 coaching",
  "Career advice",
  "Interview prep",
  "Internship search",
  "Career planning",
  "Alumni advice",
]

export const APPOINTMENT_COLUMNS =
  "id, student_id, university, advisor_id, kind, starts_at, status, created_at"

export type AppointmentRecord = {
  id: string
  student_id: string | null
  university: string | null
  advisor_id: string | null
  kind: string | null
  starts_at: string | null
  status: string
  created_at?: string
}

export function appointmentTopic(kind: string | null | undefined) {
  const value = (kind || "Advising").trim()
  const at = value.indexOf(NOTE_SEP)
  return at === -1 ? value : value.slice(0, at).trim() || "Advising"
}

export function appointmentNote(kind: string | null | undefined) {
  const value = (kind || "").trim()
  const at = value.indexOf(NOTE_SEP)
  if (at === -1) return null
  return value.slice(at + NOTE_SEP.length).trim() || null
}

export function appointmentKind(topic: string, note?: string | null) {
  const subject = topic.trim() || "Advising"
  const extra = note?.trim()
  return extra ? `${subject}${NOTE_SEP}${extra}` : subject
}

/** Live check constraint is booked | completed | no_show | cancelled. */
export function appointmentUiStatus(status: string, advisorId?: string | null) {
  if (status === "booked") return advisorId ? "confirmed" : "requested"
  return status
}

export function toAppointmentView(row: AppointmentRecord) {
  return {
    id: row.id,
    student_id: row.student_id,
    university: row.university || "",
    topic: appointmentTopic(row.kind),
    note: appointmentNote(row.kind),
    starts_at: row.starts_at || "",
    status: appointmentUiStatus(row.status, row.advisor_id),
    advisor_id: row.advisor_id,
    created_at: row.created_at,
  }
}

export function appointmentWriteStatus(uiStatus: string) {
  if (uiStatus === "confirmed" || uiStatus === "requested") return "booked"
  return uiStatus
}

export function parseFutureAppointmentTime(value: unknown, now = Date.now()) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value)
  ) {
    return null
  }
  const startsAt = new Date(value)
  if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() <= now) return null
  return startsAt
}

export type AppointmentAction = "confirmed" | "completed" | "no_show" | "cancelled"

export const APPOINTMENT_ACTION_LABEL: Record<AppointmentAction, string> = {
  confirmed: "Confirm",
  completed: "Mark completed",
  no_show: "No-show",
  cancelled: "Cancel",
}

/** Open requests (even ones whose time passed) and upcoming sessions can be given a new time. */
export function canRescheduleAppointment(display: string) {
  return display === "requested" || display === "expired" || display === "confirmed"
}

/**
 * Only the moves that make sense from a status (QA FEAT-6). A confirmed session whose
 * time has passed shows as "needs_outcome" and can only be completed or marked no-show.
 * Finished sessions have no actions.
 */
export function appointmentState(status: string, startsAt: string | null | undefined, now = Date.now()) {
  const started = Boolean(startsAt && new Date(startsAt).getTime() <= now)
  if (status === "requested") {
    return { display: started ? "expired" : "requested", actions: (started ? ["cancelled"] : ["confirmed", "cancelled"]) as AppointmentAction[] }
  }
  if (status === "confirmed") {
    return started
      ? { display: "needs_outcome", actions: ["completed", "no_show"] as AppointmentAction[] }
      : { display: "confirmed", actions: ["cancelled"] as AppointmentAction[] }
  }
  return { display: status, actions: [] as AppointmentAction[] }
}
