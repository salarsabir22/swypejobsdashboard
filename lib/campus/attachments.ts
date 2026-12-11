/**
 * Attachments for campus events and announcements.
 *
 * Neither `campus_events` nor `campus_announcements` has an attachments column, so
 * attachments travel inside the existing text field: events keep them in the
 * `<!--swype-event:…-->` meta block, announcements in a trailing
 * `<!--swype-attachments:…-->` comment that readers strip before display.
 */

export type CampusAttachment = {
  /** "link" = any URL the CDC pasted; "file" = uploaded to the campus-attachments bucket. */
  kind: "link" | "file"
  url: string
  label: string
  /** Uploaded files only. */
  mime?: string | null
  size?: number | null
}

export const CAMPUS_ATTACHMENT_BUCKET = "campus-attachments"
export const MAX_ATTACHMENTS = 10
export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

const ANNOUNCEMENT_META_RE = /\n?<!--swype-attachments:([\s\S]*?)-->/

/** Accepts http(s) URLs only; adds https:// when the scheme is missing. */
export function normalizeAttachmentUrl(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    if (!url.hostname.includes(".")) return null
    return url.toString()
  } catch {
    return null
  }
}

export function labelForUrl(url: string) {
  try {
    const parsed = new URL(url)
    const last = parsed.pathname.split("/").filter(Boolean).pop()
    return last ? `${parsed.hostname}/…/${decodeURIComponent(last)}`.slice(0, 80) : parsed.hostname
  } catch {
    return url.slice(0, 80)
  }
}

export function sanitizeAttachments(value: unknown): CampusAttachment[] {
  if (!Array.isArray(value)) return []
  const out: CampusAttachment[] = []
  for (const item of value) {
    if (!item || typeof item !== "object") continue
    const row = item as Partial<CampusAttachment>
    const url = typeof row.url === "string" ? normalizeAttachmentUrl(row.url) : null
    if (!url) continue
    out.push({
      kind: row.kind === "file" ? "file" : "link",
      url,
      label: (typeof row.label === "string" && row.label.trim() ? row.label.trim() : labelForUrl(url)).slice(0, 120),
      mime: typeof row.mime === "string" ? row.mime : null,
      size: typeof row.size === "number" && Number.isFinite(row.size) ? row.size : null,
    })
    if (out.length >= MAX_ATTACHMENTS) break
  }
  return out
}

export function encodeAnnouncementBody(body: string, attachments: CampusAttachment[]) {
  const text = stripAnnouncementMeta(body).trim()
  const clean = sanitizeAttachments(attachments)
  if (!clean.length) return text
  return `${text}\n<!--swype-attachments:${JSON.stringify(clean)}-->`
}

export function parseAnnouncementBody(body: string | null | undefined): { text: string; attachments: CampusAttachment[] } {
  const raw = body || ""
  const match = raw.match(ANNOUNCEMENT_META_RE)
  if (!match) return { text: raw.trim(), attachments: [] }
  let attachments: CampusAttachment[] = []
  try {
    attachments = sanitizeAttachments(JSON.parse(match[1] || "[]"))
  } catch {
    attachments = []
  }
  return { text: raw.replace(ANNOUNCEMENT_META_RE, "").trim(), attachments }
}

export function stripAnnouncementMeta(body: string | null | undefined) {
  return (body || "").replace(ANNOUNCEMENT_META_RE, "")
}

export function formatBytes(size: number | null | undefined) {
  if (!size || size <= 0) return ""
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
