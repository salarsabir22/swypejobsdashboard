import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { belongsToCampus, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { eventVisibleToViewer, parseEventSummary, registrationState } from "@/lib/campus/event-meta"

export const runtime = "nodejs"

/**
 * Register / unregister for a campus event. Runs server-side so capacity and the
 * registration deadline are enforced, not just hidden in the UI.
 */
export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const body = (await request.json().catch(() => null)) as { eventId?: string; going?: boolean } | null
  const eventId = body?.eventId?.trim()
  if (!eventId) return NextResponse.json({ error: "eventId is required." }, { status: 400 })

  const admin = createAdminClient()
  const { data: event } = await admin
    .from("campus_events")
    .select("id, university, summary, starts_at")
    .eq("id", eventId)
    .maybeSingle()
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 })

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  if (profile?.role !== "student") {
    return NextResponse.json({ error: "Only students can register for campus events." }, { status: 403 })
  }
  const membership = await readStudentCampusMembership(supabase, user)
  if (!membership.campusConnected || !belongsToCampus(event.university, membership.university)) {
    return NextResponse.json({ error: "This event isn’t open to your campus." }, { status: 403 })
  }
  if (!eventVisibleToViewer(event.summary, { group: membership.isAlumni ? "alumni" : "students", userId: user.id })) {
    return NextResponse.json({ error: "This event isn’t open to you." }, { status: 403 })
  }

  const started = Boolean(event.starts_at && new Date(event.starts_at).getTime() <= Date.now())
  if (started) {
    return NextResponse.json({ error: "This event has already started." }, { status: 409 })
  }

  if (body?.going === false) {
    const { error } = await admin.from("campus_event_rsvps").delete().eq("event_id", eventId).eq("student_id", user.id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, going: false })
  }

  const { data: existing } = await admin
    .from("campus_event_rsvps")
    .select("event_id")
    .eq("event_id", eventId)
    .eq("student_id", user.id)
    .maybeSingle()
  if (existing) return NextResponse.json({ ok: true, going: true })

  const { meta } = parseEventSummary(event.summary)
  const { count } = await admin
    .from("campus_event_rsvps")
    .select("event_id", { count: "exact", head: true })
    .eq("event_id", eventId)
  const state = registrationState(meta, { count: count || 0, startsAt: event.starts_at })
  if (!state.open) return NextResponse.json({ error: state.label }, { status: 409 })

  const { error } = await admin.from("campus_event_rsvps").insert({ event_id: eventId, student_id: user.id })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await admin.from("notifications").insert({
    user_id: user.id,
    type: "campus_event",
    title: "You’re registered",
    body: `See you at the event${event.starts_at ? ` on ${new Date(event.starts_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: process.env.CAMPUS_TIMEZONE || "Asia/Karachi" })}` : ""}.`,
    data: { event_id: eventId, href: `/events#${eventId}` },
  })
  return NextResponse.json({ ok: true, going: true })
}
