import { after, NextResponse } from "next/server"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { canCampus } from "@/lib/campus/rbac"
import { writeCampusAudit } from "@/lib/campus/access"
import { encodeEventSummary, parseEventSummary, type EventMeta } from "@/lib/campus/event-meta"
import { broadcastCampusPost, parseChannels, resolveBroadcastRecipients } from "@/lib/notify/campus-broadcast"

export const runtime = "nodejs"

const KINDS = new Set(["career_fair", "workshop", "info_session", "other"])

export async function POST(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!canCampus(staff.access, "view_events") && !canCampus(staff.access, "mutate")) {
    return NextResponse.json({ error: "You don’t have access to publish events." }, { status: 403 })
  }

  const body = (await request.json().catch(() => null)) as {
    university?: string
    title?: string
    kind?: string
    starts_at?: string
    ends_at?: string | null
    location?: string | null
    description?: string
    meta?: Partial<EventMeta>
    channels?: unknown
  } | null

  const university = (staff.isAdmin ? body?.university?.trim() : null) || staff.university
  if (!university) return NextResponse.json({ error: "No campus is assigned to this account." }, { status: 403 })

  const title = body?.title?.trim()
  const startsAt = body?.starts_at ? new Date(body.starts_at) : null
  if (!title || !startsAt || Number.isNaN(startsAt.getTime())) {
    return NextResponse.json({ error: "Add a title and a valid date/time." }, { status: 400 })
  }
  const endsAt = body?.ends_at ? new Date(body.ends_at) : null
  if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) {
    return NextResponse.json({ error: "End time must be after the start time." }, { status: 400 })
  }
  const meta = body?.meta || {}
  const summary = encodeEventSummary(body?.description || "", {
    format: meta.format === "virtual" ? "virtual" : "onsite",
    audiences: meta.audiences?.length ? meta.audiences : ["students"],
    groupIds: meta.groupIds || [],
    targets: meta.targets || [],
    meetLink: meta.meetLink || null,
    calendarHtmlLink: meta.calendarHtmlLink || null,
    attachments: meta.attachments || [],
    registration: meta.registration || { required: false, capacity: null, closesAt: null },
  })

  const insertRow: Record<string, unknown> = {
    university,
    title: title.slice(0, 200),
    kind: KINDS.has(body?.kind || "") ? body!.kind : "other",
    starts_at: startsAt.toISOString(),
    location: body?.location?.trim() || null,
    summary,
    created_by: staff.user.id,
  }
  if (endsAt) insertRow.ends_at = endsAt.toISOString()

  const { data: event, error } = await staff.admin.from("campus_events").insert(insertRow).select("id").single()
  if (error || !event) return NextResponse.json({ error: error?.message || "Could not create event." }, { status: 500 })

  await writeCampusAudit(staff.user.id, "event_create", "campus_event", event.id, { university, title })

  const channels = parseChannels(body?.channels)
  const recipients = await resolveBroadcastRecipients(staff.admin, {
    university,
    groups: meta.audiences?.length ? meta.audiences : ["students"],
    directoryGroupIds: meta.groupIds || [],
    userIds: (meta.targets || []).map((row) => row.id),
  })
  const when = startsAt.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: process.env.CAMPUS_TIMEZONE || "Asia/Karachi",
  })
  const { summary: sent, deliver } = await broadcastCampusPost(
    staff.admin,
    {
      kind: "event",
      id: event.id,
      university,
      title,
      body: (body?.description || "").trim(),
      when,
      path: `/events#${event.id}`,
      attachments: meta.attachments || [],
    },
    recipients,
    channels,
    staff.user.id
  )
  after(deliver)

  return NextResponse.json({ ok: true, id: event.id, notified: sent })
}

type EventRow = { id: string; university: string; title: string; starts_at: string | null; ends_at?: string | null; summary: string | null }

/** Load an event this staff member may change: same campus (admins: any). */
async function loadOwnEvent(staff: Exclude<Awaited<ReturnType<typeof requireCampusStaff>>, { error: unknown }>, id: string) {
  const { data } = await staff.admin
    .from("campus_events")
    .select("id, university, title, starts_at, ends_at, summary")
    .eq("id", id)
    .maybeSingle()
  const event = data as EventRow | null
  if (!event) return { error: NextResponse.json({ error: "That event no longer exists." }, { status: 404 }) }
  if (!staff.isAdmin && event.university !== staff.university) {
    return { error: NextResponse.json({ error: "You can only change events on your campus." }, { status: 403 }) }
  }
  return { event }
}

function canPublish(staff: Exclude<Awaited<ReturnType<typeof requireCampusStaff>>, { error: unknown }>) {
  return canCampus(staff.access, "view_events") || canCampus(staff.access, "mutate")
}

const pkWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: process.env.CAMPUS_TIMEZONE || "Asia/Karachi",
  })

/** Tell everyone registered for an event that it changed or was cancelled. */
async function notifyRegistrants(
  admin: Exclude<Awaited<ReturnType<typeof requireCampusStaff>>, { error: unknown }>["admin"],
  eventId: string,
  title: string,
  body: string,
  href: string | null
) {
  const { data } = await admin.from("campus_event_rsvps").select("student_id").eq("event_id", eventId).limit(5000)
  const ids = [...new Set(((data || []) as { student_id: string }[]).map((r) => r.student_id).filter(Boolean))]
  if (!ids.length) return 0
  await admin.from("notifications").insert(
    ids.map((user_id) => ({ user_id, type: "campus_event", title, body, data: { event_id: eventId, href } }))
  )
  return ids.length
}

/** Edit an event's details. Registered students are told what changed. */
export async function PATCH(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!canPublish(staff)) return NextResponse.json({ error: "You don’t have access to edit events." }, { status: 403 })

  const body = (await request.json().catch(() => null)) as {
    id?: string
    title?: string
    kind?: string
    starts_at?: string
    ends_at?: string | null
    location?: string | null
    description?: string
  } | null
  if (!body?.id) return NextResponse.json({ error: "Missing event." }, { status: 400 })
  const found = await loadOwnEvent(staff, body.id)
  if ("error" in found) return found.error
  const { event } = found

  const patch: Record<string, unknown> = {}
  if (typeof body.title === "string") {
    const title = body.title.trim()
    if (!title) return NextResponse.json({ error: "Add a title." }, { status: 400 })
    patch.title = title.slice(0, 200)
  }
  if (typeof body.kind === "string" && KINDS.has(body.kind)) patch.kind = body.kind
  let startsAt = event.starts_at ? new Date(event.starts_at) : null
  if (typeof body.starts_at === "string") {
    const next = new Date(body.starts_at)
    if (Number.isNaN(next.getTime())) return NextResponse.json({ error: "Pick a valid start time." }, { status: 400 })
    if (next.getTime() < Date.now() && next.getTime() !== startsAt?.getTime()) {
      return NextResponse.json({ error: "The start time is in the past." }, { status: 400 })
    }
    startsAt = next
    patch.starts_at = next.toISOString()
  }
  if (body.ends_at !== undefined) {
    const ends = body.ends_at ? new Date(body.ends_at) : null
    if (ends && (Number.isNaN(ends.getTime()) || (startsAt && ends <= startsAt))) {
      return NextResponse.json({ error: "End time must be after the start time." }, { status: 400 })
    }
    patch.ends_at = ends ? ends.toISOString() : null
  }
  if (body.location !== undefined) patch.location = body.location?.trim() || null
  if (typeof body.description === "string") {
    // Keep the audience, registration and attachments stored with the description.
    const { meta } = parseEventSummary(event.summary)
    patch.summary = encodeEventSummary(body.description, meta)
  }
  if (!Object.keys(patch).length) return NextResponse.json({ error: "Nothing to update." }, { status: 400 })

  let { error } = await staff.admin.from("campus_events").update(patch).eq("id", event.id)
  if (error && /ends_at/i.test(error.message) && "ends_at" in patch) {
    delete patch.ends_at
    const retry = await staff.admin.from("campus_events").update(patch).eq("id", event.id)
    error = retry.error
  }
  if (error) return NextResponse.json({ error: "Couldn’t save the event. Try again." }, { status: 500 })

  await writeCampusAudit(staff.user.id, "event_update", "campus_event", event.id, { fields: Object.keys(patch) })
  const timeChanged = "starts_at" in patch && patch.starts_at !== (event.starts_at ? new Date(event.starts_at).toISOString() : null)
  const notified = await notifyRegistrants(
    staff.admin,
    event.id,
    `Event updated: ${(patch.title as string) || event.title}`,
    timeChanged && startsAt ? `New time: ${pkWhen(startsAt.toISOString())} (Pakistan time).` : "The career office changed the event details.",
    `/events#${event.id}`
  )
  return NextResponse.json({ ok: true, notified })
}

/** Cancel an event: registered students get a notice, then the event and its RSVPs are removed. */
export async function DELETE(request: Request) {
  const staff = await requireCampusStaff()
  if ("error" in staff) return staff.error
  if (!canPublish(staff)) return NextResponse.json({ error: "You don’t have access to cancel events." }, { status: 403 })

  const id = new URL(request.url).searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Missing event." }, { status: 400 })
  const found = await loadOwnEvent(staff, id)
  if ("error" in found) return found.error
  const { event } = found

  const upcoming = event.starts_at ? new Date(event.starts_at).getTime() > Date.now() : true
  const notified = upcoming
    ? await notifyRegistrants(
        staff.admin,
        event.id,
        `Cancelled: ${event.title}`,
        event.starts_at
          ? `The career office cancelled this event (${pkWhen(event.starts_at)}).`
          : "The career office cancelled this event.",
        "/events"
      )
    : 0
  await staff.admin.from("campus_event_rsvps").delete().eq("event_id", event.id)
  const { error } = await staff.admin.from("campus_events").delete().eq("id", event.id)
  if (error) return NextResponse.json({ error: "Couldn’t cancel the event. Try again." }, { status: 500 })

  await writeCampusAudit(staff.user.id, "event_cancel", "campus_event", event.id, { title: event.title, notified })
  return NextResponse.json({ ok: true, notified })
}
