import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import {
  APPOINTMENT_TOPICS,
  APPOINTMENT_COLUMNS,
  appointmentKind,
  parseFutureAppointmentTime,
  toAppointmentView,
  type AppointmentRecord,
} from "@/lib/campus/appointments"
import { careerOfficeTitle, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { withTimeout } from "@/lib/async"
import { checkAdvisingTime, slotStillOpen } from "@/lib/campus/advising-availability"

export const runtime = "nodejs"

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const membership = await readStudentCampusMembership(supabase, user)
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("campus_appointments")
    .select(APPOINTMENT_COLUMNS)
    .eq("student_id", user.id)
    .order("starts_at", { ascending: true })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({
    campusConnected: membership.campusConnected,
    university: membership.university,
    careerOffice: careerOfficeTitle(membership.university),
    appointments: ((data || []) as AppointmentRecord[]).map(toAppointmentView),
  })
}

export async function POST(request: Request) {
  const controller = new AbortController()
  try {
    return await withTimeout(
      createAppointment(request, controller.signal),
      14_000,
      "Request timed out. Please try again.",
      () => controller.abort()
    )
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create the session request." },
      { status: controller.signal.aborted ? 504 : 500 }
    )
  }
}

async function createAppointment(request: Request, signal: AbortSignal) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as {
    topic?: unknown
    note?: unknown
    starts_at?: unknown
    from_slot?: unknown
  } | null
  const topic = typeof body?.topic === "string" ? body.topic.trim() : ""
  if (!topic || !body?.starts_at) {
    return NextResponse.json({ error: "Pick a topic and time." }, { status: 400 })
  }
  if (!APPOINTMENT_TOPICS.includes(topic)) {
    return NextResponse.json({ error: "Choose a valid session type." }, { status: 400 })
  }
  const startsAt = parseFutureAppointmentTime(body.starts_at)
  if (!startsAt) return NextResponse.json({ error: "Choose a valid future time." }, { status: 400 })

  const membership = await readStudentCampusMembership(supabase, user, signal)
  if (!membership.campusConnected || !membership.university) {
    return NextResponse.json(
      {
        error: `Advising is unavailable while your partnership with ${careerOfficeTitle(membership.university)} is paused.`,
      },
      { status: 403 }
    )
  }

  // Free-typed times must still fall inside CDC hours (QA FEAT-6); open slots already do.
  if (body.from_slot !== true) {
    const fit = checkAdvisingTime(startsAt)
    if (!fit.ok) return NextResponse.json({ error: fit.error }, { status: 400 })
  }

  const admin = createAdminClient()
  // One live booking per student per time.
  const { data: clash } = await admin
    .from("campus_appointments")
    .select("id")
    .eq("student_id", user.id)
    .eq("starts_at", startsAt.toISOString())
    .eq("status", "booked")
    .limit(1)
  if (clash?.length) return NextResponse.json({ error: "You already have a session booked at that time." }, { status: 409 })
  // A slot picked from the Google Calendar availability must still be free (someone may have just taken it).
  if (body.from_slot === true && !(await slotStillOpen(admin, membership.university, startsAt.toISOString()))) {
    return NextResponse.json({ error: "That slot was just taken. Pick another time." }, { status: 409 })
  }
  const { error } = await admin
    .from("campus_appointments")
    .insert({
      student_id: user.id,
      university: membership.university,
      kind: appointmentKind(topic, typeof body.note === "string" ? body.note : null),
      starts_at: startsAt.toISOString(),
      status: "booked",
    })
    .abortSignal(signal)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function PATCH(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { id?: string; status?: string } | null
  if (!body?.id || body.status !== "cancelled") {
    return NextResponse.json({ error: "id is required." }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data: existing } = await admin
    .from("campus_appointments")
    .select("id, student_id, status, advisor_id")
    .eq("id", body.id)
    .maybeSingle()
  if (!existing || existing.student_id !== user.id) {
    return NextResponse.json({ error: "Not found." }, { status: 404 })
  }
  if (existing.status !== "booked" || existing.advisor_id) {
    return NextResponse.json({ error: "This appointment can no longer be cancelled from here." }, { status: 400 })
  }
  const { error } = await admin.from("campus_appointments").update({ status: "cancelled" }).eq("id", body.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
