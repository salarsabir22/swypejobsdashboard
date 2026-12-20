/**
 * One place for how dates and times look in the app.
 *
 * Store timestamps in UTC; render them in the campus time zone (Pakistan by default), in the
 * format "11 Dec 2026, 4:15 PM". Never show seconds. Server and browser render the same text
 * because the zone is fixed, not taken from the machine.
 */
export const APP_TIMEZONE = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Karachi"
const LOCALE = "en-GB"

type DateInput = string | number | Date | null | undefined

function toDate(value: DateInput) {
  if (value == null || value === "") return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options)
  let f = fmtCache.get(key)
  if (!f) {
    f = new Intl.DateTimeFormat(LOCALE, { timeZone: APP_TIMEZONE, ...options })
    fmtCache.set(key, f)
  }
  return f
}

/** 11 Dec 2026 */
export function formatPkDate(value: DateInput, fallback = "—") {
  const date = toDate(value)
  return date ? fmt({ day: "numeric", month: "short", year: "numeric" }).format(date) : fallback
}

/** 11 Dec (year dropped when it is the current year) */
export function formatPkShortDate(value: DateInput, fallback = "—") {
  const date = toDate(value)
  if (!date) return fallback
  const sameYear = pkParts(date).year === pkParts(new Date()).year
  return fmt(sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" }).format(date)
}

/** 4:15 PM */
export function formatPkTime(value: DateInput, fallback = "—") {
  const date = toDate(value)
  return date ? fmt({ hour: "numeric", minute: "2-digit", hour12: true }).format(date).toUpperCase() : fallback
}

/** 11 Dec 2026, 4:15 PM */
export function formatPkDateTime(value: DateInput, fallback = "—") {
  const date = toDate(value)
  return date ? `${formatPkDate(date)}, ${formatPkTime(date)}` : fallback
}

/** Fri 11 Dec, 4:15 PM — for event and session lists. */
export function formatPkWeekdayDateTime(value: DateInput, fallback = "—") {
  const date = toDate(value)
  if (!date) return fallback
  return `${fmt({ weekday: "short", day: "numeric", month: "short" }).format(date)}, ${formatPkTime(date)}`
}

/** Friday 11 December */
export function formatPkLongDay(value: DateInput, fallback = "—") {
  const date = toDate(value)
  return date ? fmt({ weekday: "long", day: "numeric", month: "long" }).format(date) : fallback
}

/** December 2026 */
export function formatPkMonth(value: DateInput, fallback = "—") {
  const date = toDate(value)
  return date ? fmt({ month: "long", year: "numeric" }).format(date) : fallback
}

/** Calendar parts in the campus zone. */
export function pkParts(value: Date) {
  const parts = fmt({ year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(value)
    .reduce<Record<string, string>>((acc, p) => ((acc[p.type] = p.value), acc), {})
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
  }
}

/** YYYY-MM-DD for the campus calendar day (use for "today" logic, never toISOString().slice(0,10)). */
export function pkDayKey(value: DateInput = new Date()) {
  const date = toDate(value) || new Date()
  const p = pkParts(date)
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
}

export function isPkToday(value: DateInput) {
  const date = toDate(value)
  return date ? pkDayKey(date) === pkDayKey() : false
}

/** Good morning / afternoon / evening in campus time. */
export function pkGreeting(now = new Date()) {
  const hour = pkParts(now).hour
  if (hour >= 5 && hour < 12) return "Good morning"
  if (hour >= 12 && hour < 17) return "Good afternoon"
  if (hour >= 17 && hour < 22) return "Good evening"
  return "Hello"
}

/** Relative label for feeds and notifications: "Just now", "5m", "3h", then a date with time. */
export function formatPkRelative(value: DateInput, fallback = "—") {
  const date = toDate(value)
  if (!date) return fallback
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24 && isPkToday(date)) return `${hours}h ago`
  return `${formatPkShortDate(date)}, ${formatPkTime(date)}`
}

/** Minutes the campus zone is ahead of UTC at a given instant (Asia/Karachi: 300). */
function zoneOffsetMinutes(at: Date) {
  const p = pkParts(at)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000)
}

/** UTC start/end instants of a campus calendar day (YYYY-MM-DD, default today). */
export function pkDayBounds(dayKey?: string | null) {
  const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : pkDayKey()
  const [y, m, d] = key.split("-").map(Number)
  const guess = new Date(Date.UTC(y, m - 1, d, 12))
  const offset = zoneOffsetMinutes(guess)
  const start = new Date(Date.UTC(y, m - 1, d) - offset * 60000)
  const end = new Date(start.getTime() + 86400000 - 1)
  return { start, end, label: key }
}

/** Shown next to every picker, so nobody assumes their device's time zone. */
export const APP_TIMEZONE_LABEL = APP_TIMEZONE === "Asia/Karachi" ? "Pakistan time" : APP_TIMEZONE.replace(/_/g, " ")

const pad2 = (n: number) => String(n).padStart(2, "0")

/**
 * A picker value ("2026-12-18T09:00") is a campus wall-clock time, whatever zone the device
 * is in. Turn it into the UTC instant to store. Never use `new Date(value)` on it: that reads
 * the device's zone, which is how 9:00 AM was saved as 2:00 PM.
 */
export function pkLocalToIso(value: string | null | undefined) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value || "")
  if (!m) return null
  const [, y, mo, d, h = "00", mi = "00"] = m
  const asUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi))
  const check = new Date(asUtc)
  if (check.getUTCMonth() !== Number(mo) - 1 || check.getUTCDate() !== Number(d)) return null
  return new Date(asUtc - zoneOffsetMinutes(new Date(asUtc)) * 60000).toISOString()
}

/** The reverse: a stored instant as the campus wall-clock string a picker takes. */
export function toPkLocal(value: DateInput) {
  const date = toDate(value)
  if (!date) return ""
  const p = pkParts(date)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}T${pad2(p.hour)}:${pad2(p.minute)}`
}
