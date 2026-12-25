import { Calendar, Plus } from "lucide-react"
import { loadCampusPage } from "@/lib/campus/page-data"
import { canCampus } from "@/lib/campus/rbac"
import { createClient } from "@/lib/supabase/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { eventFormatLabel, parseEventSummary, registrationState } from "@/lib/campus/event-meta"
import { AttachmentList } from "@/components/campus/AttachmentList"
import { formatAnnouncementAudience } from "@/lib/campus/announcement-audience"
import { CampusFrame } from "@/components/campus/CampusFrame"
import { EventForm, ExportCsvButton } from "@/components/campus/CampusActions"
import { googleCalendarNotice } from "@/lib/hiring/google-connect"
import { EventRowActions } from "@/components/campus/EventRowActions"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { StatusBadge } from "@/components/ui/status-badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { DateTile } from "@/components/dashboard/DateTile"
import { formatPkWeekdayDateTime } from "@/lib/datetime"
import { humanLabel } from "@/lib/status-label"

/** Started events move to Past, most recent first (QA FEAT-5). */
function splitByStart<T extends { starts_at: string | null }>(rows: T[], now = Date.now()) {
  const started = (row: T) => Boolean(row.starts_at && new Date(row.starts_at).getTime() <= now)
  return { upcoming: rows.filter((row) => !started(row)), past: rows.filter(started).reverse() }
}

export default async function CampusEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ campus?: string; range?: string; from?: string; to?: string; calendar?: string }>
}) {
  const { snapshot } = await loadCampusPage(searchParams, "view_events")
  const params = await searchParams
  const university = snapshot.access.university || snapshot.attention[0]?.university || "Campus"
  // Anyone who can open Events can publish (matches Announcements). Faculty had view-only mutate before.
  const canCreate = canCampus(snapshot.access, "view_events") || canCampus(snapshot.access, "mutate")
  const supabase = await createClient()
  type EventListRow = { id: string; title: string; kind: string | null; starts_at: string | null; summary: string | null; location: string | null; ends_at?: string | null }
  const eventQuery = (fields: string) =>
    supabase.from("campus_events").select(fields).eq("university", university).order("starts_at", { ascending: true }).limit(40)
  // ends_at is read for editing; fall back if this workspace doesn't have the column.
  const withEnds = await eventQuery("id, title, kind, starts_at, summary, location, ends_at")
  const events = (withEnds.error ? (await eventQuery("id, title, kind, starts_at, summary, location")).data : withEnds.data) as EventListRow[] | null

  const eventRows = (events || []).filter((row) => !String(row.summary || "").startsWith("INTERNATIONAL_PROGRAM"))

  // RSVPs per event plus the attendee names, so the CDC can see who is coming.
  const admin = createAdminClient()
  const eventIds = eventRows.map((row) => row.id)
  const { data: rsvpRows } = eventIds.length
    ? await admin
        .from("campus_event_rsvps")
        .select("event_id, student_id, hired_from_event, created_at")
        .in("event_id", eventIds)
        .limit(5000)
    : { data: [] as { event_id: string; student_id: string; hired_from_event: boolean | null; created_at: string | null }[] }
  const rsvpStudentIds = [...new Set((rsvpRows || []).map((row) => row.student_id).filter(Boolean))]
  const { data: rsvpStudents } = rsvpStudentIds.length
    ? await admin.from("profiles").select("id, full_name").in("id", rsvpStudentIds)
    : { data: [] as { id: string; full_name: string | null }[] }
  const nameById = new Map((rsvpStudents || []).map((row) => [row.id, row.full_name]))
  const { data: rsvpStudentProfiles } = rsvpStudentIds.length
    ? await admin.from("student_profiles").select("id, campus_student_id, degree, phone").in("id", rsvpStudentIds)
    : { data: [] as { id: string; campus_student_id: string | null; degree: string | null; phone: string | null }[] }
  const studentById = new Map((rsvpStudentProfiles || []).map((row) => [row.id, row]))

  const rsvpsByEvent = new Map<
    string,
    { id: string; name: string; hired: boolean; studentId: string; program: string; phone: string; registeredAt: string }[]
  >()
  for (const row of (rsvpRows || []) as { event_id: string; student_id: string; hired_from_event: boolean | null; created_at?: string | null }[]) {
    const list = rsvpsByEvent.get(row.event_id) || []
    const student = studentById.get(row.student_id)
    list.push({
      id: row.student_id,
      name: nameById.get(row.student_id) || "Student",
      hired: row.hired_from_event === true,
      studentId: student?.campus_student_id || "",
      program: student?.degree || "",
      phone: student?.phone || "",
      registeredAt: row.created_at ? new Date(row.created_at).toISOString() : "",
    })
    rsvpsByEvent.set(row.event_id, list)
  }

  const calendarResult = googleCalendarNotice(params.calendar)
  const calendarNotice =
    params.calendar === "connected"
      ? "Google Calendar connected. You can schedule virtual events with Meet from the create form."
      : calendarResult?.text ?? null

  const { upcoming, past } = splitByStart(eventRows)
  // Each heading counts only the events listed under it. Upcoming used to include past
  // registrations, so it said 25 above an event showing 0 / 20 (DEV-27).
  const registrationsLabel = (list: typeof eventRows) => {
    const total = list.reduce((sum, row) => sum + (rsvpsByEvent.get(row.id)?.length || 0), 0)
    return `${list.length} event${list.length === 1 ? "" : "s"} · ${total.toLocaleString()} registration${total === 1 ? "" : "s"}`
  }
  const renderEvents = (list: typeof eventRows, isPast = false) => (
    <ul className="-my-5 divide-y divide-sj-line">
      {list.map((row) => {
        const { description, meta } = parseEventSummary(row.summary)
        const attendees = rsvpsByEvent.get(row.id) || []
        const registration = registrationState(meta, { count: attendees.length, startsAt: row.starts_at })
        return (
          <li key={row.id} id={row.id} className="flex scroll-mt-24 gap-4 py-5">
            <DateTile value={row.starts_at} muted={isPast} />
            <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[0.9375rem] font-semibold text-sj-ink">{row.title}</p>
                <p className="text-sm text-muted-foreground">
                  {[
                    row.kind ? humanLabel(row.kind) : null,
                    eventFormatLabel(meta.format),
                    row.location,
                    row.starts_at ? formatPkWeekdayDateTime(row.starts_at) : "Date to be announced",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold tabular-nums text-sj-ink">
                  {attendees.length}
                  {meta.registration.capacity !== null ? ` / ${meta.registration.capacity}` : ""} {isPast ? "registered" : "going"}
                </span>
                {meta.registration.required ? <StatusBadge value="Registration required" /> : null}
                {meta.registration.capacity !== null || meta.registration.closesAt ? (
                  <StatusBadge value={registration.label} />
                ) : null}
                {canCreate ? (
                  <EventRowActions
                    id={row.id}
                    title={row.title}
                    startsAt={row.starts_at}
                    endsAt={row.ends_at ?? null}
                    location={row.location}
                    description={description}
                    registered={attendees.length}
                    isPast={isPast}
                  />
                ) : null}
              </div>
            </div>
            <p className="text-[0.8125rem] text-muted-foreground">
              Visibility: {formatAnnouncementAudience(meta.audiences.join(","))}
              {meta.groupIds.length ? ` · ${meta.groupIds.length} group${meta.groupIds.length === 1 ? "" : "s"}` : ""}
              {meta.targets.length ? ` · ${meta.targets.length} named invitee${meta.targets.length === 1 ? "" : "s"}` : ""}
            </p>
            {description ? <p className="line-clamp-2 text-sm text-muted-foreground">{description}</p> : null}
            <AttachmentList attachments={meta.attachments} />
            {attendees.length ? (
              <details className="text-[0.8125rem]">
                <summary className="cursor-pointer font-medium text-primary">Registration list</summary>
                <div className="mt-2">
                  <ExportCsvButton
                    filename={`${row.title.replace(/[^\w-]+/g, "-").toLowerCase()}-registrations.csv`}
                    rows={attendees.map((attendee) => ({
                      name: attendee.name,
                      student_id: attendee.studentId,
                      program: attendee.program,
                      phone: attendee.phone,
                      registered_at: attendee.registeredAt,
                      hired_from_event: attendee.hired ? "yes" : "no",
                    }))}
                  />
                </div>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {attendees
                    .slice()
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((attendee) => (
                      <li
                        key={attendee.id}
                        className="rounded-full border border-border px-2.5 py-0.5 text-muted-foreground"
                      >
                        {attendee.name}
                        {attendee.studentId ? ` · ${attendee.studentId}` : ""}
                        {attendee.hired ? " · hired" : ""}
                      </li>
                    ))}
                </ul>
              </details>
            ) : (
              <p className="text-[0.8125rem] text-muted-foreground">{isPast ? "Nobody registered." : "No registrations yet."}</p>
            )}
            </div>
          </li>
        )
      })}
    </ul>
  )

  return (
    <CampusFrame
      snapshot={snapshot}
      showRange={false}
      title="Campus"
      description="Events, advising, notices and study-abroad listings your students see. Create fairs, workshops and info sessions here."
      actions={
        canCreate ? (
          <Dialog
            // Back from connecting Google Calendar: reopen the form they left (DEV-55).
            defaultOpen={Boolean(params.calendar)}
          >
            <DialogTrigger asChild>
              <Button className="rounded-full">
                <Plus className="h-4 w-4" />
                Create event
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>Create event</DialogTitle>
                <DialogDescription>
                  Title, schedule, format, description, and who should see it — including groups and named invitees.
                </DialogDescription>
              </DialogHeader>
              <EventForm university={university} />
            </DialogContent>
          </Dialog>
        ) : null
      }
    >
      {calendarNotice ? <p className="text-sm text-muted-foreground">{calendarNotice}</p> : null}

      {canCreate ? null : (
        <DashboardEmptyState
          icon={Calendar}
          title="View only"
          description="Your campus role can browse events, but creating them needs edit access."
        />
      )}

      <DashboardPanel
        title="Upcoming"
        badge={registrationsLabel(upcoming)}
        description="Each event shows registrations against capacity. Open the list to see who registered or export it."
      >
        {upcoming.length ? (
          renderEvents(upcoming)
        ) : (
          <DashboardEmptyState
            icon={Calendar}
            title="No events yet"
            description={eventRows.length ? "Nothing scheduled ahead. Use Create event to publish the next fair or workshop." : "Use Create event to publish a fair or workshop. Students see it on Events when visibility includes them."}
          />
        )}
      </DashboardPanel>

      {past.length ? (
        <DashboardPanel title="Past" badge={registrationsLabel(past)} description="Registrations stay available for follow-up and export.">
          {renderEvents(past, true)}
        </DashboardPanel>
      ) : null}
    </CampusFrame>
  )
}
