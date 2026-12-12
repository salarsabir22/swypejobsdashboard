import type { SupabaseClient } from "@supabase/supabase-js"
import { parseAnnouncementAudience } from "@/lib/campus/announcement-audience"
import { parseAnnouncementBody } from "@/lib/campus/attachments"
import { broadcastCampusPost, parseChannels, resolveBroadcastRecipients } from "@/lib/notify/campus-broadcast"

/**
 * Publish-later announcements (QA FEAT-7).
 *
 * A scheduled row is stored at once with `publish_at` in the future. Readers hide it
 * until then (`isScheduledForLater`), and notifications go out when a delivery pass
 * finds it due. The pass runs from the daily cron and, throttled, from the
 * student unread-badge poll, so delivery happens within about a minute of
 * `publish_at` while anyone is online.
 *
 * Both columns come from migration 20261212_qa_fixes.sql (section 9). Before it is
 * applied the queries below fail quietly and nothing is scheduled.
 */

/** True while a row's publish time is still ahead. Rows without one are live. */
export function isScheduledForLater(row: { publish_at?: string | null }, now: number = Date.now()) {
  if (!row.publish_at) return false
  const t = new Date(row.publish_at).getTime()
  return Number.isFinite(t) && t > now
}

/** Sort key for feeds: a scheduled post counts from when it went live. */
export function announcementLiveAt(row: { publish_at?: string | null; created_at?: string | null }) {
  return row.publish_at || row.created_at || ""
}

/** Postgres/PostgREST errors that mean "this column isn't deployed yet". */
export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|schema cache/i.test(error.message || "")
}

let lastPass = 0
const PASS_INTERVAL_MS = 60_000

/** Deliver notifications for scheduled announcements whose time has come. */
export async function deliverDueAnnouncements(admin: SupabaseClient, opts: { force?: boolean; limit?: number } = {}) {
  const now = Date.now()
  if (!opts.force && now - lastPass < PASS_INTERVAL_MS) return { delivered: 0, skipped: true }
  lastPass = now
  const nowIso = new Date(now).toISOString()

  const { data, error } = await admin
    .from("campus_announcements")
    .select("id, university, title, body, audience, created_by, scheduled_channels")
    .lte("publish_at", nowIso)
    .is("notified_at", null)
    .order("publish_at", { ascending: true })
    .limit(opts.limit ?? 10)
  if (error || !data?.length) return { delivered: 0, skipped: false }

  let delivered = 0
  for (const row of data as Array<{
    id: string
    university: string
    title: string
    body: string | null
    audience: string | null
    created_by: string | null
    scheduled_channels: unknown
  }>) {
    // Claim the row first so two overlapping passes never notify twice.
    const { data: claimed } = await admin
      .from("campus_announcements")
      .update({ notified_at: nowIso })
      .eq("id", row.id)
      .is("notified_at", null)
      .select("id")
    if (!claimed?.length) continue

    try {
      const { text, attachments } = parseAnnouncementBody(row.body)
      const recipients = await resolveBroadcastRecipients(admin, {
        university: row.university,
        groups: parseAnnouncementAudience(row.audience),
      })
      const { deliver } = await broadcastCampusPost(
        admin,
        { kind: "announcement", id: row.id, university: row.university, title: row.title, body: text, path: "/announcements", attachments },
        recipients,
        parseChannels(row.scheduled_channels),
        row.created_by || ""
      )
      await deliver()
      delivered += 1
    } catch (e) {
      console.warn("[scheduled-announcements] delivery failed", row.id, e)
    }
  }
  return { delivered, skipped: false }
}
