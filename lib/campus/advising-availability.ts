/**
 * Bookable CDC advising slots from advisors' Google Calendars.
 *
 * Every campus staff member who connected Google Calendar (Advising & interviews →
 * Google Calendar) contributes free/busy. A slot is offered when at least one
 * connected advisor is free and fewer sessions are already booked at that time
 * than there are free advisors. Server-only.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { fetchAvailability, type CalendarBusy } from "@/lib/hiring/google-calendar"
import { sameCampus } from "@/lib/jobs/curation"

export const ADVISING_TIMEZONE = process.env.CAMPUS_TIMEZONE?.trim() || "Asia/Karachi"
const SLOT_MINUTES = 30
const DAY_START_HOUR = Number(process.env.ADVISING_DAY_START_HOUR || 9)
const DAY_END_HOUR = Number(process.env.ADVISING_DAY_END_HOUR || 17)
/** Students can't book closer than this to now. */
const LEAD_MINUTES = 120

function hourLabel(hour: number) {
  const h = ((hour + 11) % 12) + 1
  return `${h} ${hour < 12 ? "am" : "pm"}`
}

/** Human label for the CDC's bookable hours, e.g. "Mon–Fri, 9 am – 5 pm (Pakistan time)". */
export const ADVISING_HOURS_LABEL = `Mon–Fri, ${hourLabel(DAY_START_HOUR)} – ${hourLabel(DAY_END_HOUR)}${
  ADVISING_TIMEZONE === "Asia/Karachi" ? " (Pakistan time)" : ` (${ADVISING_TIMEZONE})`
}`

/**
 * Whether a requested start fits CDC hours: a weekday, a full session before closing,
 * and at least the booking lead time from now (QA FEAT-6).
 */
export function checkAdvisingTime(start: Date, now = Date.now(), tz = ADVISING_TIMEZONE): { ok: true } | { ok: false; error: string } {
  if (start.getTime() < now + LEAD_MINUTES * 60_000) {
    return { ok: false, error: `Book at least ${LEAD_MINUTES / 60} hours ahead.` }
  }
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(start)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || ""
  const weekday = get("weekday")
  const minutes = Number(get("hour")) * 60 + Number(get("minute"))
  if (weekday === "Sat" || weekday === "Sun" || minutes < DAY_START_HOUR * 60 || minutes + SLOT_MINUTES > DAY_END_HOUR * 60) {
    return { ok: false, error: `Pick a time within CDC hours: ${ADVISING_HOURS_LABEL}.` }
  }
  return { ok: true }
}

export type AdvisingSlot = { start: string; end: string; label: string; dayLabel: string; free: number }

/** Minutes east of UTC for `tz` at `date` (e.g. +300 for Asia/Karachi). */
function tzOffsetMinutes(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"))
  return Math.round((asUtc - date.getTime()) / 60_000)
}

/** UTC instant for a wall-clock time in `tz`. */
function zonedInstant(y: number, m: number, d: number, hour: number, minute: number, tz: string) {
  const guess = new Date(Date.UTC(y, m, d, hour, minute))
  return new Date(guess.getTime() - tzOffsetMinutes(guess, tz) * 60_000)
}

function localDateParts(date: Date, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value || ""
  return { y: Number(get("year")), m: Number(get("month")) - 1, d: Number(get("day")), weekday: get("weekday") }
}

/** Candidate working-hour slots (Mon–Fri) for the next `days` days, in the campus timezone. */
function candidateSlots(days: number, tz = ADVISING_TIMEZONE) {
  const out: { start: Date; end: Date }[] = []
  const earliest = Date.now() + LEAD_MINUTES * 60_000
  for (let offset = 0; offset < days; offset++) {
    const { y, m, d, weekday } = localDateParts(new Date(Date.now() + offset * 86_400_000), tz)
    if (weekday === "Sat" || weekday === "Sun") continue
    for (let minutes = DAY_START_HOUR * 60; minutes + SLOT_MINUTES <= DAY_END_HOUR * 60; minutes += SLOT_MINUTES) {
      const start = zonedInstant(y, m, d, Math.floor(minutes / 60), minutes % 60, tz)
      if (start.getTime() < earliest) continue
      out.push({ start, end: new Date(start.getTime() + SLOT_MINUTES * 60_000) })
    }
  }
  return out
}

function overlaps(start: number, end: number, busy: { start: number; end: number }[]) {
  return busy.some((b) => start < b.end && end > b.start)
}

/** Staff user ids at this campus that have a Google Calendar connected. */
export async function connectedAdvisors(admin: SupabaseClient, university: string) {
  const { data: staff } = await admin.from("campus_staff").select("user_id, university, staff_role").limit(2000)
  const ids = (staff || [])
    .filter((row) => sameCampus(row.university, university) && row.staff_role !== "auditor")
    .map((row) => row.user_id as string)
  if (!ids.length) return []
  const { data: connections, error } = await admin
    .from("recruiter_calendar_connections")
    .select("recruiter_id")
    .in("recruiter_id", ids)
  if (error) return []
  return (connections || []).map((row) => row.recruiter_id as string)
}

export async function advisingSlots(admin: SupabaseClient, university: string, days = 10) {
  const advisors = await connectedAdvisors(admin, university)
  if (!advisors.length) return { connected: false, slots: [] as AdvisingSlot[] }

  const from = new Date()
  const to = new Date(Date.now() + (days + 1) * 86_400_000)
  const busyByAdvisor = (
    await Promise.all(
      advisors.map((id) =>
        fetchAvailability(id, from, to)
          .then((res) => (res ? res.busy : null))
          .catch(() => null)
      )
    )
  )
    .filter((busy): busy is CalendarBusy[] => Array.isArray(busy))
    .map((busy) => busy.map((b) => ({ start: new Date(b.start).getTime(), end: new Date(b.end).getTime() })))
  if (!busyByAdvisor.length) return { connected: false, slots: [] as AdvisingSlot[] }

  const { data: booked } = await admin
    .from("campus_appointments")
    .select("starts_at, university")
    .eq("status", "booked")
    .gte("starts_at", from.toISOString())
    .lt("starts_at", to.toISOString())
    .limit(5000)
  const bookedAt = new Map<number, number>()
  for (const row of booked || []) {
    if (!sameCampus(row.university, university)) continue
    const t = new Date(row.starts_at).getTime()
    bookedAt.set(t, (bookedAt.get(t) || 0) + 1)
  }

  const slots: AdvisingSlot[] = []
  for (const slot of candidateSlots(days)) {
    const s = slot.start.getTime()
    const e = slot.end.getTime()
    const free = busyByAdvisor.filter((busy) => !overlaps(s, e, busy)).length
    const taken = bookedAt.get(s) || 0
    if (free - taken <= 0) continue
    slots.push({
      start: slot.start.toISOString(),
      end: slot.end.toISOString(),
      label: slot.start.toLocaleTimeString("en-GB", { timeZone: ADVISING_TIMEZONE, hour: "numeric", minute: "2-digit", hour12: true }),
      dayLabel: slot.start.toLocaleDateString("en-GB", { timeZone: ADVISING_TIMEZONE, weekday: "short", day: "numeric", month: "short" }),
      free: free - taken,
    })
  }
  return { connected: true, slots }
}

/** True when `iso` is one of the currently offered slots (used to validate bookings). */
export async function slotStillOpen(admin: SupabaseClient, university: string, iso: string) {
  const { connected, slots } = await advisingSlots(admin, university, 14)
  if (!connected) return true
  const t = new Date(iso).getTime()
  return slots.some((slot) => new Date(slot.start).getTime() === t)
}
