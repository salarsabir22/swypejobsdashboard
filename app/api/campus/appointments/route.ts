import { NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import {
  APPOINTMENT_COLUMNS,
  appointmentNote,
  appointmentTopic,
  appointmentWriteStatus,
  toAppointmentView,
  type AppointmentRecord,
} from "@/lib/campus/appointments"
import { createCalendarEvent } from "@/lib/hiring/google-calendar"

export const runtime = "nodejs"

const STATUSES = ["confirmed", "completed", "cancelled", "no_show"] as const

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
  const ids = [...new Set(rows.map((row) => row.student_id).filter(Boolean))] as string[]
  const { data: profiles } = ids.length ? await staff.admin.from("profiles").select("id, full_name").in("id", ids) : { data: [] }
  const names = new Map((profiles || []).map((p) => [p.id, p.full_name]))
  return NextResponse.json({
    appointments: rows.map((row) => ({
      ...toAppointmentView(row),
      student_name: names.get(row.student_id || "") || "Student",
    })),
  })
}

export async function PATCH(request: Request) {
  const staff = await requireCampusCapabilityApi("mutate")
  if ("error" in staff) return staff.error

  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null
  if (!body?.id || !STATUSES.includes(body.status as (typeof STATUSES)[number])) {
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
  const nextStatus = appointmentWriteStatus(body.status as (typeof STATUSES)[number])
  const { error } = await staff.admin
    .from("campus_appointments")
    .update({ status: nextStatus, advisor_id: staff.user.id })
    .eq("id", body.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  let calendar: { added: boolean; meetLink: string | null; error?: string } = { added: false, meetLink: null }
  if (body.status === "confirmed") {
    // Put the session on the confirming advisor's Google Calendar (if connected) and invite the student.
    if (row.starts_at && row.student_id) {
      try {
        const [{ data: authUser }, { data: student }] = await Promise.all([
          staff.admin.auth.admin.getUserById(row.student_id),
          staff.admin.from("profiles").select("full_name").eq("id", row.student_id).maybeSingle(),
        ])
        const result = await createCalendarEvent({
          recruiterId: staff.user.id,
          title: `CDC advising · ${appointmentTopic(row.kind)} · ${student?.full_name || "Student"}`,
          start: row.starts_at,
          description: [appointmentNote(row.kind), "Booked through SwypeJobs CDC advising."].filter(Boolean).join(" · "),
          virtual: true,
          attendeeEmails: authUser?.user?.email ? [authUser.user.email] : [],
        })
        calendar = { added: result.created, meetLink: result.hangoutLink }
      } catch (error) {
        calendar = { added: false, meetLink: null, error: error instanceof Error ? error.message : "Calendar error" }
      }
    }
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
