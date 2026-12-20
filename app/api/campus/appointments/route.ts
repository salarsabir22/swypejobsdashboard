import { NextResponse } from "next/server"
import { formatPkDateTime } from "@/lib/datetime"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import {
  APPOINTMENT_COLUMNS,
  appointmentNote,
  appointmentTopic,
  appointmentWriteStatus,
  toAppointmentView,
  appointmentState,
  appointmentUiStatus,
  canRescheduleAppointment,
  parseFutureAppointmentTime,
  type AppointmentRecord,
} from "@/lib/campus/appointments"
import { calendarEventId, createCalendarEvent, deleteCalendarEvent, moveCalendarEvent } from "@/lib/hiring/google-calendar"
import type { SupabaseClient } from "@supabase/supabase-js"
import { sameCampus } from "@/lib/jobs/curation"

export const runtime = "nodejs"

const STATUSES = ["confirmed", "completed", "cancelled", "no_show"] as const

/** Staff at this campus who can take advising sessions (QA FEAT-6 advisor assignment). */
async function campusAdvisors(admin: SupabaseClient, university: string | null) {
  if (!university) return [] as Array<{ id: string; name: string }>
  const { data } = await admin.from("campus_staff").select("user_id, university").limit(500)
  const ids = [...new Set((data || []).filter((row) => sameCampus(row.university, university)).map((row) => row.user_id as string))]
  if (!ids.length) return []
  const { data: profiles } = await admin.from("profiles").select("id, full_name").in("id", ids)
  return (profiles || [])
    .map((p) => ({ id: p.id as string, name: (p.full_name as string | null)?.trim() || "Staff member" }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

type CalendarResult = { added: boolean; meetLink: string | null; error?: string }

/** Put a confirmed session on an advisor's Google Calendar (if connected) and invite the student. */
async function addToCalendar(admin: SupabaseClient, row: AppointmentRecord, advisorId: string): Promise<CalendarResult> {
  if (!row.starts_at || !row.student_id) return { added: false, meetLink: null }
  try {
    const [{ data: authUser }, { data: student }] = await Promise.all([
      admin.auth.admin.getUserById(row.student_id),
      admin.from("profiles").select("full_name").eq("id", row.student_id).maybeSingle(),
    ])
    const result = await createCalendarEvent({
      recruiterId: advisorId,
      eventId: calendarEventId(row.id),
      title: `CDC advising · ${appointmentTopic(row.kind)} · ${student?.full_name || "Student"}`,
      start: row.starts_at,
      description: [appointmentNote(row.kind), "Booked through SwypeJobs CDC advising."].filter(Boolean).join(" · "),
      virtual: true,
      attendeeEmails: authUser?.user?.email ? [authUser.user.email] : [],
    })
    return { added: result.created, meetLink: result.hangoutLink }
  } catch (error) {
    return { added: false, meetLink: null, error: error instanceof Error ? error.message : "Calendar error" }
  }
}

export async function GET() {
  const staff = await requireCampusCapabilityApi("view_advising")
  if ("error" in staff) return staff.error
  if (!staff.isAdmin && !staff.university) {
    return NextResponse.json({ error: "No campus is assigned to this account." }, { status: 403 })
  }

  let query = staff.admin.from("campus_appointments").select(APPOINTMENT_COLUMNS).order("starts_at", { ascending: true }).limit(200)
  if (staff.university) query = query.eq("university", staff.university)
  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const rows = (data || []) as AppointmentRecord[]
  const advisors = await campusAdvisors(staff.admin, staff.university)
  const ids = [
    ...new Set([...rows.map((row) => row.student_id), ...rows.map((row) => row.advisor_id)].filter(Boolean)),
  ] as string[]
  const { data: profiles } = ids.length ? await staff.admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] }
  const names = new Map((profiles || []).map((p) => [p.id, p.full_name]))
  return NextResponse.json({
    me: staff.user.id,
    advisors,
    appointments: rows.map((row) => ({
      ...toAppointmentView(row),
      student_name: names.get(row.student_id || "") || "Student",
      advisor_name: row.advisor_id ? names.get(row.advisor_id) || "Advisor" : null,
    })),
  })
}

export async function PATCH(request: Request) {
  const staff = await requireCampusCapabilityApi("mutate")
  if ("error" in staff) return staff.error

  const body = (await request.json().catch(() => null)) as {
    id?: string
    status?: string
    advisorId?: string
    startsAt?: string
  } | null
  const reschedule = Boolean(body?.id && !body?.status && body?.startsAt)
  const reassign = Boolean(body?.id && !body?.status && !reschedule && body?.advisorId)
  if (!body?.id || (!reassign && !reschedule && !STATUSES.includes(body.status as (typeof STATUSES)[number]))) {
    return NextResponse.json({ error: "id and status are required." }, { status: 400 })
  }
  const { data: existing } = await staff.admin
    .from("campus_appointments")
    .select(APPOINTMENT_COLUMNS)
    .eq("id", body.id)
    .maybeSingle()
  if (!existing) return NextResponse.json({ error: "Not found." }, { status: 404 })
  const row = existing as AppointmentRecord
  if (staff.university && row.university !== staff.university) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  // Advisor must be staff at the session's campus.
  let advisorId = row.advisor_id || staff.user.id
  if (body.advisorId) {
    const advisors = await campusAdvisors(staff.admin, row.university)
    if (!advisors.some((a) => a.id === body.advisorId)) {
      return NextResponse.json({ error: "Pick an advisor from this campus’s career office." }, { status: 400 })
    }
    advisorId = body.advisorId
  }

  if (reschedule) {
    const startsAt = parseFutureAppointmentTime(body.startsAt)
    if (!startsAt) return NextResponse.json({ error: "Pick a time in the future." }, { status: 400 })
    const ui = appointmentState(appointmentUiStatus(row.status, row.advisor_id), row.starts_at)
    if (!canRescheduleAppointment(ui.display)) {
      return NextResponse.json({ error: "Only open requests and upcoming sessions can be moved." }, { status: 409 })
    }
    const iso = startsAt.toISOString()
    if (row.starts_at && new Date(row.starts_at).toISOString() === iso) return NextResponse.json({ ok: true })
    if (row.advisor_id) {
      const { data: clash } = await staff.admin
        .from("campus_appointments")
        .select("id")
        .eq("advisor_id", row.advisor_id)
        .eq("status", "booked")
        .eq("starts_at", iso)
        .neq("id", row.id)
        .limit(1)
      if (clash?.length) return NextResponse.json({ error: "The advisor already has a session at that time." }, { status: 409 })
    }
    const { error } = await staff.admin.from("campus_appointments").update({ starts_at: iso }).eq("id", row.id)
    if (error) return NextResponse.json({ error: "Could not move the session. Try again." }, { status: 500 })
    if (row.student_id) {
      await staff.admin.from("notifications").insert({
        user_id: row.student_id,
        type: "appointment",
        title: "Advising appointment moved",
        body: `${appointmentTopic(row.kind)} is now on ${formatPkDateTime(iso)}.`,
        data: { appointment_id: row.id, href: "/appointments" },
      })
    }
    if (ui.display !== "confirmed" || !row.advisor_id) return NextResponse.json({ ok: true })
    const moved = await moveCalendarEvent({ recruiterId: row.advisor_id, eventId: calendarEventId(row.id), start: iso }).catch(() => false)
    return NextResponse.json({ ok: true, moveCalendarEvent: !moved })
  }

  if (reassign) {
    const ui = appointmentState(appointmentUiStatus(row.status, row.advisor_id), row.starts_at)
    if (ui.display !== "confirmed") {
      return NextResponse.json({ error: "Only upcoming confirmed sessions can be reassigned." }, { status: 409 })
    }
    if (advisorId === row.advisor_id) return NextResponse.json({ ok: true })
    const { error } = await staff.admin.from("campus_appointments").update({ advisor_id: advisorId }).eq("id", row.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    // Off the old advisor's calendar, then onto the new one's.
    if (row.advisor_id) await deleteCalendarEvent({ recruiterId: row.advisor_id, eventId: calendarEventId(row.id) }).catch(() => false)
    await addToCalendar(staff.admin, row, advisorId)
    if (advisorId !== staff.user.id) {
      await staff.admin.from("notifications").insert({
        user_id: advisorId,
        type: "appointment",
        title: "Advising session assigned to you",
        body: `${appointmentTopic(row.kind)} · ${row.starts_at ? formatPkDateTime(row.starts_at) : "time to be set"}`,
        data: { appointment_id: row.id, href: "/campus/appointments" },
      })
    }
    return NextResponse.json({ ok: true })
  }

  // Server-side guard for the status machine: e.g. no Confirm on a finished session (QA FEAT-6).
  const allowed = appointmentState(appointmentUiStatus(row.status, row.advisor_id), row.starts_at).actions as string[]
  if (!allowed.includes(body.status as string)) {
    return NextResponse.json({ error: "That action isn’t available for this session any more. Refresh to see its current status." }, { status: 409 })
  }
  const nextStatus = appointmentWriteStatus(body.status as (typeof STATUSES)[number])
  const { error } = await staff.admin
    .from("campus_appointments")
    // Keep the assigned advisor when someone else records the outcome; confirm assigns.
    .update({ status: nextStatus, advisor_id: advisorId })
    .eq("id", body.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (body.status === "cancelled" && row.student_id) {
    await staff.admin.from("notifications").insert({
      user_id: row.student_id,
      type: "appointment",
      title: "Advising appointment cancelled",
      body: `${appointmentTopic(row.kind)}${row.starts_at ? ` on ${formatPkDateTime(row.starts_at)}` : ""} was cancelled by the career office. You can book another time.`,
      data: { appointment_id: row.id, href: "/appointments" },
    })
  }
  if (body.status === "cancelled" && row.advisor_id) {
    await deleteCalendarEvent({ recruiterId: row.advisor_id, eventId: calendarEventId(row.id) }).catch(() => false)
  }
  let calendar: CalendarResult = { added: false, meetLink: null }
  if (body.status === "confirmed") {
    calendar = await addToCalendar(staff.admin, row, advisorId)
    const when = row.starts_at
      ? new Date(row.starts_at).toLocaleString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
          timeZone: process.env.CAMPUS_TIMEZONE || "Asia/Karachi",
        })
      : "the scheduled time"
    await staff.admin.from("notifications").insert({
      user_id: row.student_id,
      type: "appointment",
      title: "Advising appointment confirmed",
      body: `${appointmentTopic(row.kind)} on ${when}${calendar.meetLink ? ` · Join: ${calendar.meetLink}` : ""}`,
      data: { appointment_id: row.id, href: "/appointments", meet_link: calendar.meetLink },
    })
  }
  return NextResponse.json({ ok: true, calendar })
}
