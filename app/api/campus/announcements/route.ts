import { after, NextResponse } from "next/server"
import { requireCampusCapabilityApi } from "@/lib/campus/staff-api"
import { writeCampusAudit } from "@/lib/campus/access"
import { parseAnnouncementAudience, serializeAnnouncementAudience } from "@/lib/campus/announcement-audience"
import { encodeAnnouncementBody, sanitizeAttachments } from "@/lib/campus/attachments"
import { broadcastCampusPost, parseChannels, resolveBroadcastRecipients } from "@/lib/notify/campus-broadcast"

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
  } | null

  const university = (staff.isAdmin ? body?.university?.trim() : null) || staff.university
  if (!university) return NextResponse.json({ error: "No campus is assigned to this account." }, { status: 403 })

  const title = body?.title?.trim()
  const text = body?.body?.trim()
  if (!title || !text) return NextResponse.json({ error: "Title and body are required." }, { status: 400 })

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
    })
    .select("id")
    .single()
  if (error || !row) return NextResponse.json({ error: error?.message || "Couldn’t publish." }, { status: 500 })

  await writeCampusAudit(staff.user.id, "announcement_create", "campus_announcement", row.id, { university, title })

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
