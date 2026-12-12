import {
  ANNOUNCEMENT_AUDIENCE_GROUPS,
  parseAnnouncementAudience,
  serializeAnnouncementAudience,
  type AnnouncementAudienceGroup,
} from "@/lib/campus/announcement-audience"
import { sanitizeAttachments, type CampusAttachment } from "@/lib/campus/attachments"
import { APP_TIMEZONE } from "@/lib/datetime"

export type EventFormat = "virtual" | "onsite"

export type EventAudienceTarget = {
  id: string
  name: string
  kind: "person" | "company"
}

/** Registration rules. RSVP is always available; `required` makes the event registration-only. */
export type EventRegistration = {
  required: boolean
  /** Max registrations; null = unlimited. */
  capacity: number | null
  /** ISO timestamp after which registration closes; null = until the event starts. */
  closesAt: string | null
}

export type EventMeta = {
  format: EventFormat
  audiences: AnnouncementAudienceGroup[]
  groupIds: string[]
  targets: EventAudienceTarget[]
  meetLink?: string | null
  calendarHtmlLink?: string | null
  attachments: CampusAttachment[]
  registration: EventRegistration
}

export function defaultRegistration(): EventRegistration {
  return { required: false, capacity: null, closesAt: null }
}

function sanitizeRegistration(value: unknown): EventRegistration {
  const row = (value && typeof value === "object" ? value : {}) as Partial<EventRegistration>
  const capacity = Number(row.capacity)
  const closes = typeof row.closesAt === "string" && !Number.isNaN(new Date(row.closesAt).getTime()) ? row.closesAt : null
  return {
    required: row.required === true,
    capacity: Number.isInteger(capacity) && capacity > 0 ? Math.min(capacity, 100000) : null,
    closesAt: closes,
  }
}

const META_RE = /<!--swype-event:([\s\S]*?)-->/

export function defaultEventMeta(): EventMeta {
  return {
    format: "onsite",
    audiences: ["students"],
    groupIds: [],
    targets: [],
    meetLink: null,
    calendarHtmlLink: null,
    attachments: [],
    registration: defaultRegistration(),
  }
}

export function encodeEventSummary(description: string, meta: EventMeta) {
  const payload: EventMeta = {
    format: meta.format === "virtual" ? "virtual" : "onsite",
    audiences: parseAnnouncementAudience(serializeAnnouncementAudience(meta.audiences)),
    groupIds: [...new Set(meta.groupIds.filter(Boolean))],
    targets: meta.targets
      .filter((row) => row.id && row.name)
      .map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind === "company" ? "company" : "person",
      })),
    meetLink: meta.meetLink || null,
    calendarHtmlLink: meta.calendarHtmlLink || null,
    attachments: sanitizeAttachments(meta.attachments),
    registration: sanitizeRegistration(meta.registration),
  }
  const body = description.trim()
  return `<!--swype-event:${JSON.stringify(payload)}-->${body ? `\n${body}` : ""}`
}

export function parseEventSummary(summary: string | null | undefined): { description: string; meta: EventMeta } {
  const raw = summary || ""
  const match = raw.match(META_RE)
  if (!match) {
    return { description: raw.trim(), meta: defaultEventMeta() }
  }
  let meta = defaultEventMeta()
  try {
    const parsed = JSON.parse(match[1] || "{}") as Partial<EventMeta>
    meta = {
      format: parsed.format === "virtual" ? "virtual" : "onsite",
      audiences: Array.isArray(parsed.audiences)
        ? ANNOUNCEMENT_AUDIENCE_GROUPS.filter((group) => parsed.audiences!.includes(group))
        : ["students"],
      groupIds: Array.isArray(parsed.groupIds) ? parsed.groupIds.filter((id): id is string => typeof id === "string") : [],
      targets: Array.isArray(parsed.targets)
        ? parsed.targets
            .filter((row): row is EventAudienceTarget => Boolean(row && typeof row === "object" && (row as EventAudienceTarget).id))
            .map((row) => ({
              id: String(row.id),
              name: String(row.name || "Invitee"),
              kind: row.kind === "company" ? "company" : "person",
            }))
        : [],
      meetLink: typeof parsed.meetLink === "string" ? parsed.meetLink : null,
      calendarHtmlLink: typeof parsed.calendarHtmlLink === "string" ? parsed.calendarHtmlLink : null,
      attachments: sanitizeAttachments(parsed.attachments),
      registration: sanitizeRegistration(parsed.registration),
    }
    if (!meta.audiences.length) meta.audiences = ["students"]
  } catch {
    /* keep defaults */
  }
  const description = raw.replace(META_RE, "").trim()
  return { description, meta }
}

export function eventVisibleToViewer(
  summary: string | null | undefined,
  viewer: { group: AnnouncementAudienceGroup; userId?: string | null }
) {
  const { meta } = parseEventSummary(summary)
  if (meta.targets.some((row) => row.id === viewer.userId)) return true
  return meta.audiences.includes(viewer.group)
}

export function eventFormatLabel(format: EventFormat) {
  return format === "virtual" ? "Virtual" : "On-site"
}

export type RegistrationState = {
  open: boolean
  full: boolean
  closed: boolean
  remaining: number | null
  label: string
}

/** Whether a student can still register, given the current RSVP count. */
export function registrationState(
  meta: EventMeta,
  opts: { count: number; startsAt?: string | null; now?: number }
): RegistrationState {
  const now = opts.now ?? Date.now()
  const { capacity, closesAt } = meta.registration
  const started = opts.startsAt ? new Date(opts.startsAt).getTime() <= now : false
  const closed = started || (closesAt ? new Date(closesAt).getTime() <= now : false)
  const remaining = capacity === null ? null : Math.max(0, capacity - opts.count)
  const full = remaining === 0
  const label = closed
    ? "Registration closed"
    : full
      ? "Fully booked"
      : remaining !== null
        ? `${remaining} seat${remaining === 1 ? "" : "s"} left`
        : closesAt
          ? `Register by ${new Date(closesAt).toLocaleString("en-GB", { timeZone: APP_TIMEZONE, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`
          : "Open"
  return { open: !closed && !full, full, closed, remaining, label }
}
