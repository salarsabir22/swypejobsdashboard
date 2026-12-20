import { announcementTargetsGroup, type AnnouncementAudienceGroup } from "@/lib/campus/announcement-audience"
import { belongsToCampus, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { announcementLiveAt, isScheduledForLater } from "@/lib/campus/scheduled-announcements"

const REPLY_WINDOW_MS = 30 * 86_400_000

export function isStaleForReply(liveAt: string | null | undefined, now = Date.now()) {
  const t = liveAt ? new Date(liveAt).getTime() : NaN
  return Number.isFinite(t) && now - t > REPLY_WINDOW_MS
}

/** One campus notice as a student sees it. */
export type StudentAnnouncementRow = {
  id: string
  title: string
  body: string
  audience: string | null
  requires_ack: boolean | null
  expires_at: string | null
  created_at: string | null
  university: string | null
}

// "*" so publish_at is read where the column exists, without failing where it doesn't yet.
const ANNOUNCEMENT_COLUMNS = "*"

export type AnnouncementInbox = {
  campusConnected: boolean
  isAlumni: boolean
  university: string | null
  announcements: StudentAnnouncementRow[]
  acked: Set<string>
  /** Not opened or acknowledged yet — drives the bell and nav badges. */
  pending: number
  /** Requires an explicit acknowledgement and is still outstanding. */
  awaitingReply: number
}

const EMPTY: AnnouncementInbox = {
  campusConnected: false,
  isAlumni: false,
  university: null,
  announcements: [],
  acked: new Set<string>(),
  pending: 0,
  awaitingReply: 0,
}

/**
 * Notices targeted at this student. "Read" is tracked in `announcement_acks`
 * (the only per-user receipt table available), so opening the announcements page
 * clears plain notices while required ones stay until acknowledged.
 */
export async function loadAnnouncementInbox(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  user: { id: string; user_metadata?: Record<string, unknown> | null },
  opts: { limit?: number } = {}
): Promise<AnnouncementInbox> {
  const membership = await readStudentCampusMembership(supabase, user)
  const university = membership.university
  const campusConnected = membership.campusConnected !== false
  if (!university || !campusConnected) {
    return { ...EMPTY, university, isAlumni: membership.isAlumni }
  }

  const [rowsRes, acksRes] = await Promise.all([
    supabase
      .from("campus_announcements")
      .select(ANNOUNCEMENT_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(60),
    supabase.from("announcement_acks").select("announcement_id").eq("user_id", user.id).limit(200),
  ])

  const acked = new Set<string>(
    ((acksRes.error ? [] : acksRes.data) || []).map((row: { announcement_id: string }) => row.announcement_id)
  )
  const viewerGroup: AnnouncementAudienceGroup = membership.isAlumni ? "alumni" : "students"
  const announcements = ((rowsRes.error ? [] : rowsRes.data) || [])
    .filter(
      (row: { university?: string | null; audience?: string | null; expires_at?: string | null; publish_at?: string | null }) => {
        if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return false
        if (isScheduledForLater(row)) return false
        if (!belongsToCampus(row.university, university)) return false
        return announcementTargetsGroup(row.audience, viewerGroup)
      }
    )
    .sort((a: { publish_at?: string | null; created_at?: string | null }, b: { publish_at?: string | null; created_at?: string | null }) =>
      announcementLiveAt(b).localeCompare(announcementLiveAt(a))
    )
    .slice(0, opts.limit ?? 40)
    // A required notice with no end date stops asking for a reply after 30 days:
    // November notices still said "Needs a reply" in mid-December.
    .map((row: StudentAnnouncementRow & { publish_at?: string | null }) =>
      row.requires_ack && !row.expires_at && isStaleForReply(announcementLiveAt(row))
        ? { ...row, requires_ack: false }
        : row
    ) as StudentAnnouncementRow[]

  return {
    campusConnected: true,
    isAlumni: membership.isAlumni,
    university,
    announcements,
    acked,
    pending: announcements.filter((row) => !acked.has(row.id)).length,
    awaitingReply: announcements.filter((row) => row.requires_ack && !acked.has(row.id)).length,
  }
}
