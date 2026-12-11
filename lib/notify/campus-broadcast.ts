/**
 * Fan a career-office post (event or announcement) out to its audience:
 * in-app notification always, plus email and/or WhatsApp when the CDC ticks them.
 * Server-only — uses the service-role client.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import type { AnnouncementAudienceGroup } from "@/lib/campus/announcement-audience"
import type { CampusAttachment } from "@/lib/campus/attachments"
import { getCampusDirectoryGroup } from "@/lib/campus/groups"
import { sameCampus } from "@/lib/jobs/curation"
import { studentIsAlumni } from "@/lib/jobs/targeting"
import { emailUser } from "@/lib/email/send"
import { campusNoticeEmail } from "@/lib/email/templates"
import { siteUrl } from "@/lib/email/mailer"
import { sendWhatsapp, whatsappConfigured } from "@/lib/notify/whatsapp"

export type BroadcastChannels = { email: boolean; whatsapp: boolean }

export type BroadcastAudience = {
  university: string
  groups: AnnouncementAudienceGroup[]
  directoryGroupIds?: string[]
  /** Named people / companies picked by id. */
  userIds?: string[]
}

const MAX_RECIPIENTS = 3000

export function parseChannels(value: unknown): BroadcastChannels {
  const row = (value && typeof value === "object" ? value : {}) as Partial<BroadcastChannels>
  return { email: row.email === true, whatsapp: row.whatsapp === true }
}

export function channelAvailability() {
  return { email: true, whatsapp: whatsappConfigured() }
}

/** Resolve the audience to concrete user ids for one campus. */
export async function resolveBroadcastRecipients(admin: SupabaseClient, audience: BroadcastAudience) {
  const ids = new Set<string>()
  const wantStudents = audience.groups.includes("students")
  const wantAlumni = audience.groups.includes("alumni")

  if (wantStudents || wantAlumni) {
    // is_alumni isn't on every deployment; fall back to graduation-year inference.
    let rows: Array<Record<string, unknown>> = []
    for (const columns of [
      "id, university, graduation_year, still_enrolled, is_alumni",
      "id, university, graduation_year, still_enrolled",
    ]) {
      const res = await admin.from("student_profiles").select(columns).not("university", "is", null).limit(10000)
      if (!res.error) {
        rows = (res.data || []) as unknown as Array<Record<string, unknown>>
        break
      }
    }
    for (const row of rows) {
      if (!sameCampus(row.university as string, audience.university)) continue
      const alumni = studentIsAlumni(row as Parameters<typeof studentIsAlumni>[0])
      if ((alumni && wantAlumni) || (!alumni && wantStudents)) ids.add(String(row.id))
    }
  }

  if (audience.groups.includes("employers")) {
    const { data } = await admin.from("campus_employer_partners").select("recruiter_id, university").limit(5000)
    for (const row of data || []) {
      if (row.recruiter_id && sameCampus(row.university, audience.university)) ids.add(row.recruiter_id)
    }
  }

  for (const groupId of audience.directoryGroupIds || []) {
    const group = await getCampusDirectoryGroup(groupId).catch(() => null)
    if (!group || !sameCampus(group.university, audience.university)) continue
    for (const id of group.memberIds) ids.add(id)
  }

  for (const id of audience.userIds || []) if (id && !id.startsWith("partner:")) ids.add(id)

  return [...ids].slice(0, MAX_RECIPIENTS)
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map((item) => run(item).catch(() => undefined)))
  }
}

export type CampusPost = {
  kind: "event" | "announcement"
  id: string
  university: string
  title: string
  body: string
  when?: string | null
  path: string
  attachments?: CampusAttachment[]
}

/** Insert in-app notifications now; returns a function that delivers email/WhatsApp (run it after the response). */
export async function broadcastCampusPost(
  admin: SupabaseClient,
  post: CampusPost,
  recipients: string[],
  channels: BroadcastChannels,
  actorId: string
) {
  const notificationRows = recipients
    .filter((id) => id !== actorId)
    .map((userId) => ({
      user_id: userId,
      type: post.kind === "event" ? "campus_event" : "campus_announcement",
      title: post.kind === "event" ? `New event: ${post.title}` : post.title,
      body: post.body.slice(0, 280) || (post.when ? `On ${post.when}` : "From your career office"),
      data: { [`${post.kind}_id`]: post.id, university: post.university, href: post.path, source: "career_office" },
    }))
  let inApp = 0
  for (let i = 0; i < notificationRows.length; i += 500) {
    const { error } = await admin.from("notifications").insert(notificationRows.slice(i, i + 500))
    if (!error) inApp += Math.min(500, notificationRows.length - i)
  }

  const targets = notificationRows.map((row) => row.user_id)
  const wantWhatsapp = channels.whatsapp && whatsappConfigured()

  const deliver = async () => {
    if (channels.email) {
      await inBatches(targets, 6, (userId) =>
        emailUser(
          admin,
          userId,
          (name) =>
            campusNoticeEmail({
              recipientName: name,
              university: post.university,
              kind: post.kind,
              title: post.title,
              body: post.body,
              when: post.when,
              path: post.path,
              attachments: post.attachments,
            }),
          { [`${post.kind}_id`]: post.id }
        )
      )
    }
    if (wantWhatsapp) {
      const phones: Array<{ id: string; phone: string }> = []
      for (let i = 0; i < targets.length; i += 300) {
        const { data } = await admin.from("student_profiles").select("id, phone").in("id", targets.slice(i, i + 300))
        for (const row of data || []) if (row.phone) phones.push({ id: row.id, phone: row.phone })
      }
      await inBatches(phones, 8, async (row) => {
        const result = await sendWhatsapp({
          to: row.phone,
          title: post.title,
          body: post.when ? `${post.when}. ${post.body}` : post.body,
          link: `${siteUrl()}${post.path}`,
        })
        if (!result.ok && !result.skipped) console.error("[whatsapp]", post.kind, row.id, result.error)
      })
    }
  }

  return {
    summary: {
      recipients: targets.length,
      inApp,
      email: channels.email ? targets.length : 0,
      whatsapp: wantWhatsapp,
    },
    deliver,
  }
}
