import { after, NextResponse } from "next/server"
import { requireCampusStaff } from "@/lib/campus/staff-api"
import { canCampus } from "@/lib/campus/rbac"
import { writeCampusAudit } from "@/lib/campus/access"
import { encodeEventSummary, type EventMeta } from "@/lib/campus/event-meta"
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
