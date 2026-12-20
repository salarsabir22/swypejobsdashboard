import { after, NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import { parseAnnouncementAudience, serializeAnnouncementAudience } from "@/lib/campus/announcement-audience"
import { encodeAnnouncementBody, parseAnnouncementBody, sanitizeAttachments } from "@/lib/campus/attachments"
import { broadcastCampusPost, parseChannels, resolveBroadcastRecipients } from "@/lib/notify/campus-broadcast"
import { isMissingColumnError } from "@/lib/campus/scheduled-announcements"

export const runtime = "nodejs"

export async function POST(request: Request) {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error

  const body = (await request.json().catch(() => null)) as {
    university?: string
    title?: string
    body?: string
    audience?: string[]
    requiresAck?: boolean
    attachments?: unknown
    channels?: unknown
    expiresAt?: string | null
    publishAt?: string | null
  } | null

  const university = (staff.isAdmin ? body?.university?.trim() : null) || staff.university
  if (!university) return NextResponse.json({ error: "No campus is assigned to this account." }, { status: 403 })

  const title = body?.title?.trim()
  const text = body?.body?.trim()
  if (!title || !text) return NextResponse.json({ error: "Title and body are required." }, { status: 400 })

  let expiresAt: string | null = null
  if (body?.expiresAt) {
    const t = new Date(body.expiresAt).getTime()
    if (!Number.isFinite(t) || t < Date.now()) {
      return NextResponse.json({ error: "The end date must be in the future." }, { status: 400 })
    }
    expiresAt = new Date(t).toISOString()
  }

  // Publish later (QA FEAT-7): stored now, hidden from readers and notified when due.
  let publishAt: string | null = null
  if (body?.publishAt) {
    const t = new Date(body.publishAt).getTime()
    if (!Number.isFinite(t) || t < Date.now() - 60_000) {
      return NextResponse.json({ error: "The publish time must be in the future." }, { status: 400 })
    }
    if (t > Date.now() + 1000 * 60 * 60 * 24 * 90) {
      return NextResponse.json({ error: "Schedule up to 90 days ahead." }, { status: 400 })
    }
    if (expiresAt && new Date(expiresAt).getTime() <= t) {
      return NextResponse.json({ error: "The end date must come after the publish time." }, { status: 400 })
    }
    // Within a minute counts as "now".
    if (t > Date.now() + 60_000) publishAt = new Date(t).toISOString()
  }

  const audience = serializeAnnouncementAudience(Array.isArray(body?.audience) ? body.audience : ["students"])
  const attachments = sanitizeAttachments(body?.attachments)

  const { data: row, error } = await staff.admin
    .from("campus_announcements")
    .insert({
      university,
      title: title.slice(0, 200),
      body: encodeAnnouncementBody(text, attachments),
      audience,
      requires_ack: body?.requiresAck === true,
      created_by: staff.user.id,
      ...(expiresAt ? { expires_at: expiresAt } : {}),
      ...(publishAt ? { publish_at: publishAt, scheduled_channels: parseChannels(body?.channels) } : {}),
    })
    .select("id")
    .single()
  if (publishAt && isMissingColumnError(error)) {
    return NextResponse.json(
      { error: "Scheduling isn’t switched on for this workspace yet. Publish now, or try again after the database update." },
      { status: 400 }
    )
  }
  if (error || !row) return NextResponse.json({ error: error?.message || "Couldn’t publish." }, { status: 500 })

  await writeCampusAudit(staff.user.id, "announcement_create", "campus_announcement", row.id, { university, title, publishAt })

  if (publishAt) return NextResponse.json({ ok: true, id: row.id, scheduled: publishAt })

  const recipients = await resolveBroadcastRecipients(staff.admin, {
    university,
    groups: parseAnnouncementAudience(audience),
  })
  const { summary, deliver } = await broadcastCampusPost(
    staff.admin,
    {
      kind: "announcement",
      id: row.id,
      university,
      title,
      body: text,
      path: "/announcements",
      attachments,
    },
    recipients,
    parseChannels(body?.channels),
    staff.user.id
  )
  after(deliver)

  return NextResponse.json({ ok: true, id: row.id, notified: summary })
}

async function loadOwnAnnouncement(staff: { admin: SupabaseClient; university: string | null; isAdmin: boolean }, id: string) {
  const { data } = await staff.admin.from("campus_announcements").select("id, university, title").eq("id", id).maybeSingle()
  if (!data) return { error: NextResponse.json({ error: "Announcement not found." }, { status: 404 }) }
  if (!staff.isAdmin && data.university !== staff.university) {
    return { error: NextResponse.json({ error: "That announcement belongs to another campus." }, { status: 403 }) }
  }
  return { row: data as { id: string; university: string; title: string } }
}

/** End an announcement now, or move its end date (QA FEAT-7). */
export async function PATCH(request: Request) {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error
  const body = (await request.json().catch(() => null)) as
    | { id?: string; expiresAt?: string | null; endNow?: boolean; title?: string; text?: string }
    | null
  const id = body?.id?.trim()
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 })
  const found = await loadOwnAnnouncement(staff, id)
  if ("error" in found) return found.error

  // Edit the wording after publishing (notices couldn't be edited at all). Attachments stay.
  if (typeof body?.title === "string" || typeof body?.text === "string") {
    const patch: Record<string, unknown> = {}
    if (typeof body.title === "string") {
      const title = body.title.trim()
      if (!title) return NextResponse.json({ error: "Add a title." }, { status: 400 })
      patch.title = title.slice(0, 200)
    }
    if (typeof body.text === "string") {
      const text = body.text.trim()
      if (!text) return NextResponse.json({ error: "Write the announcement." }, { status: 400 })
      const { data: current } = await staff.admin.from("campus_announcements").select("body").eq("id", id).maybeSingle()
      patch.body = encodeAnnouncementBody(text, parseAnnouncementBody((current as { body?: string } | null)?.body).attachments)
    }
    const { error } = await staff.admin.from("campus_announcements").update(patch).eq("id", id)
    if (error) return NextResponse.json({ error: "Couldn’t save the changes. Try again." }, { status: 500 })
    await writeCampusAudit(staff.user.id, "announcement_edit", "campus_announcement", id, {
      university: found.row.university,
      fields: Object.keys(patch),
    })
    return NextResponse.json({ ok: true })
  }

  let expiresAt: string | null = null
  if (body?.endNow) expiresAt = new Date().toISOString()
  else if (body?.expiresAt) {
    const t = new Date(body.expiresAt).getTime()
    if (!Number.isFinite(t)) return NextResponse.json({ error: "Invalid date." }, { status: 400 })
    expiresAt = new Date(t).toISOString()
  }
  const { error } = await staff.admin.from("campus_announcements").update({ expires_at: expiresAt }).eq("id", id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await writeCampusAudit(staff.user.id, body?.endNow ? "announcement_end" : "announcement_update", "campus_announcement", id, {
    university: found.row.university,
    expires_at: expiresAt,
  })
  return NextResponse.json({ ok: true, expiresAt })
}

export async function DELETE(request: Request) {
  const staff = await requireCampusCapabilityApi("view_actions")
  if ("error" in staff) return staff.error
  const body = (await request.json().catch(() => null)) as { id?: string } | null
  const id = body?.id?.trim()
  if (!id) return NextResponse.json({ error: "id is required." }, { status: 400 })
  const found = await loadOwnAnnouncement(staff, id)
  if ("error" in found) return found.error
  await staff.admin.from("announcement_acks").delete().eq("announcement_id", id)
  const { error } = await staff.admin.from("campus_announcements").delete().eq("id", id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  await writeCampusAudit(staff.user.id, "announcement_delete", "campus_announcement", id, {
    university: found.row.university,
    title: found.row.title,
  })
  return NextResponse.json({ ok: true })
}
