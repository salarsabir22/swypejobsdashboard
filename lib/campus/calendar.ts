/**
 * One calendar for everything the career office runs: events & workshops,
 * CDC advising sessions, and employer interviews. Server-only (service role),
 * callers must check access first.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { appointmentTopic, appointmentUiStatus } from "@/lib/campus/appointments"
import { eventVisibleToViewer, parseEventSummary } from "@/lib/campus/event-meta"
import { belongsToCampus } from "@/lib/campus/student-campus"
import { sameCampus } from "@/lib/jobs/curation"

import type { CalendarItem } from "@/lib/campus/calendar-types"

export type { CalendarItem, CalendarItemKind } from "@/lib/campus/calendar-types"
export { CALENDAR_KIND_LABEL } from "@/lib/campus/calendar-types"

export function calendarWindow(month?: string | null) {
  const base = month && /^\d{4}-\d{2}$/.test(month) ? new Date(`${month}-01T00:00:00`) : new Date()
  const start = new Date(base.getFullYear(), base.getMonth(), 1)
  const end = new Date(base.getFullYear(), base.getMonth() + 1, 1)
  // Pad a week each side so the month grid's leading/trailing days are filled.
  const from = new Date(start)
  from.setDate(from.getDate() - 7)
  const to = new Date(end)
  to.setDate(to.getDate() + 7)
  const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`
  return { from, to, monthKey: key }
}

type Admin = SupabaseClient

async function campusStudentIds(admin: Admin, university: string) {
  const { data } = await admin.from("student_profiles").select("id, university").not("university", "is", null).limit(10000)
  return (data || []).filter((row) => sameCampus(row.university, university)).map((row) => row.id as string)
}

async function namesFor(admin: Admin, ids: string[]) {
  const map = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await admin.from("profiles").select("id, full_name").in("id", ids.slice(i, i + 300))
    for (const row of data || []) map.set(row.id, row.full_name || "")
  }
  return map
}

async function loadEvents(admin: Admin, opts: { from: Date; to: Date; filter: (row: { university: string | null; summary: string | null }) => boolean; hrefBase: string }) {
  const { data } = await admin
    .from("campus_events")
    .select("id, title, kind, starts_at, ends_at, location, summary, university")
    .gte("starts_at", opts.from.toISOString())
    .lt("starts_at", opts.to.toISOString())
    .order("starts_at", { ascending: true })
    .limit(1000)
  return (data || [])
    .filter((row) => !String(row.summary || "").startsWith("INTERNATIONAL_PROGRAM") && opts.filter(row))
    .map<CalendarItem>((row) => {
      const { meta } = parseEventSummary(row.summary)
      return {
        id: `event:${row.id}`,
        kind: "event",
        subtype: row.kind || null,
        title: row.title,
        subtitle: meta.format === "virtual" ? "Virtual" : row.location || "On-site",
        start: row.starts_at,
        end: row.ends_at || null,
        status: null,
        location: row.location || meta.meetLink || null,
        href: `${opts.hrefBase}#${row.id}`,
      }
    })
}

async function loadInterviews(admin: Admin, opts: { from: Date; to: Date; studentIds: string[]; href: (matchId: string) => string; showStudent: boolean }) {
  if (!opts.studentIds.length) return [] as CalendarItem[]
  const matches: Array<{ id: string; student_id: string; job_id: string | null; recruiter_id: string | null }> = []
  for (let i = 0; i < opts.studentIds.length; i += 300) {
    const { data } = await admin
      .from("matches")
      .select("id, student_id, job_id, recruiter_id")
      .in("student_id", opts.studentIds.slice(i, i + 300))
      .limit(5000)
    matches.push(...((data || []) as typeof matches))
  }
  if (!matches.length) return []
  const proposals: Array<{ id: string; match_id: string; proposed_at: string; duration_minutes: number | null; location_or_link: string | null; status: string }> = []
  const matchIds = matches.map((row) => row.id)
  for (let i = 0; i < matchIds.length; i += 300) {
    const { data } = await admin
      .from("interview_proposals")
      .select("id, match_id, proposed_at, duration_minutes, location_or_link, status")
      .in("match_id", matchIds.slice(i, i + 300))
      .in("status", ["pending", "accepted"])
      .gte("proposed_at", opts.from.toISOString())
      .lt("proposed_at", opts.to.toISOString())
      .limit(2000)
    proposals.push(...((data || []) as typeof proposals))
  }
  if (!proposals.length) return []
  const matchById = new Map(matches.map((row) => [row.id, row]))
  const jobIds = [...new Set(proposals.map((p) => matchById.get(p.match_id)?.job_id).filter(Boolean) as string[])]
  const recruiterIds = [...new Set(proposals.map((p) => matchById.get(p.match_id)?.recruiter_id).filter(Boolean) as string[])]
  const studentIds = [...new Set(proposals.map((p) => matchById.get(p.match_id)?.student_id).filter(Boolean) as string[])]
  const [{ data: jobs }, { data: companies }, students] = await Promise.all([
    jobIds.length ? admin.from("jobs").select("id, title").in("id", jobIds) : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    recruiterIds.length
      ? admin.from("recruiter_profiles").select("id, company_name").in("id", recruiterIds)
      : Promise.resolve({ data: [] as { id: string; company_name: string | null }[] }),
    opts.showStudent ? namesFor(admin, studentIds) : Promise.resolve(new Map<string, string>()),
  ])
  const jobTitle = new Map((jobs || []).map((row) => [row.id, row.title]))
  const company = new Map((companies || []).map((row) => [row.id, row.company_name || "Employer"]))
  return proposals.map<CalendarItem>((proposal) => {
    const match = matchById.get(proposal.match_id)
    const start = new Date(proposal.proposed_at)
    const end = new Date(start.getTime() + (proposal.duration_minutes || 30) * 60_000)
    const role = (match?.job_id && jobTitle.get(match.job_id)) || "Interview"
    const employer = (match?.recruiter_id && company.get(match.recruiter_id)) || "Employer"
    const student = match ? students.get(match.student_id) : null
    return {
      id: `interview:${proposal.id}`,
      kind: "interview",
      subtype: null,
      title: `${role} · ${employer}`,
      subtitle: opts.showStudent ? student || "Student" : proposal.status === "pending" ? "Awaiting your reply" : "Confirmed",
      start: start.toISOString(),
      end: end.toISOString(),
      status: proposal.status,
      location: proposal.location_or_link,
      href: match ? opts.href(match.id) : null,
    }
  })
}

/** CDC view: every event, advising session and interview for one campus. */
export async function loadCampusCalendar(admin: Admin, university: string, from: Date, to: Date) {
  const [events, appointmentsRes, studentIds] = await Promise.all([
    loadEvents(admin, { from, to, filter: (row) => sameCampus(row.university, university), hrefBase: "/campus/events" }),
    admin
      .from("campus_appointments")
      .select("id, student_id, university, advisor_id, kind, starts_at, status")
      .gte("starts_at", from.toISOString())
      .lt("starts_at", to.toISOString())
      .neq("status", "cancelled")
      .limit(2000),
    campusStudentIds(admin, university),
  ])
  const appointments = (appointmentsRes.data || []).filter((row) => sameCampus(row.university, university))
  const names = await namesFor(admin, [...new Set(appointments.map((row) => row.student_id).filter(Boolean) as string[])])
  const advising = appointments.map<CalendarItem>((row) => ({
    id: `advising:${row.id}`,
    kind: "advising",
    subtype: appointmentTopic(row.kind),
    title: `${appointmentTopic(row.kind)} · ${names.get(row.student_id || "") || "Student"}`,
    subtitle: null,
    start: row.starts_at,
    end: new Date(new Date(row.starts_at).getTime() + 30 * 60_000).toISOString(),
    status: appointmentUiStatus(row.status, row.advisor_id),
    location: null,
    href: "/campus/appointments",
  }))
  const interviews = await loadInterviews(admin, { from, to, studentIds, href: () => "/campus/appointments", showStudent: true })
  return sortItems([...events, ...advising, ...interviews])
}

/** Student view: events they can see, their advising sessions, and their interviews. */
export async function loadStudentCalendar(
  admin: Admin,
  opts: { userId: string; university: string | null; isAlumni: boolean; from: Date; to: Date }
) {
  const [events, rsvps, appointmentsRes, interviews] = await Promise.all([
    opts.university
      ? loadEvents(admin, {
          from: opts.from,
          to: opts.to,
          hrefBase: "/events",
          filter: (row) =>
            belongsToCampus(row.university, opts.university) &&
            eventVisibleToViewer(row.summary, { group: opts.isAlumni ? "alumni" : "students", userId: opts.userId }),
        })
      : Promise.resolve([] as CalendarItem[]),
    admin.from("campus_event_rsvps").select("event_id").eq("student_id", opts.userId),
    admin
      .from("campus_appointments")
      .select("id, kind, starts_at, status, advisor_id")
      .eq("student_id", opts.userId)
      .gte("starts_at", opts.from.toISOString())
      .lt("starts_at", opts.to.toISOString())
      .neq("status", "cancelled"),
    loadInterviews(admin, { from: opts.from, to: opts.to, studentIds: [opts.userId], href: (id) => `/chat/${id}`, showStudent: false }),
  ])
  const going = new Set((rsvps.data || []).map((row) => `event:${row.event_id}`))
  const advising = (appointmentsRes.data || []).map<CalendarItem>((row) => ({
    id: `advising:${row.id}`,
    kind: "advising",
    subtype: appointmentTopic(row.kind),
    title: `CDC · ${appointmentTopic(row.kind)}`,
    subtitle: null,
    start: row.starts_at,
    end: new Date(new Date(row.starts_at).getTime() + 30 * 60_000).toISOString(),
    status: appointmentUiStatus(row.status, row.advisor_id),
    location: null,
    href: "/appointments",
  }))
  return sortItems([
    ...events.map((item) => (going.has(item.id) ? { ...item, status: "registered" } : item)),
    ...advising,
    ...interviews,
  ])
}

function sortItems(items: CalendarItem[]) {
  return items.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
}
