import { listActiveEmployerPartnerUniversities } from "@/lib/campus/partnership"
import { sameCampus } from "@/lib/jobs/curation"
import { redirect } from "next/navigation"
import { Calendar } from "lucide-react"
import { getRequestUser } from "@/lib/nav/app-shell-user"
import { belongsToCampus, readStudentCampusMembership } from "@/lib/campus/student-campus"
import { eventFormatLabel, eventVisibleToViewer, parseEventSummary, registrationState } from "@/lib/campus/event-meta"
import { createAdminClient } from "@/lib/supabase/admin"
import { AttachmentList } from "@/components/campus/AttachmentList"
import { EventRsvpButton } from "@/components/portal/EventRsvpButton"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { StatusBadge } from "@/components/ui/status-badge"
import { humanLabel } from "@/lib/status-label"
import { formatPkDateTime } from "@/lib/datetime"

/** Started events move to Past (most recent first) and lose the RSVP button (QA FEAT-5). */
function splitByStart<T extends { starts_at: string | null }>(rows: T[], now = Date.now()) {
  const started = (row: T) => Boolean(row.starts_at && new Date(row.starts_at).getTime() <= now)
  return { upcoming: rows.filter((row) => !started(row)), past: rows.filter(started).reverse() }
}

export default async function EventsPage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/events")

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle()
  const membership = await readStudentCampusMembership(supabase, user)
  const university = membership.university
  const isRecruiter = profile?.role === "recruiter"
  // Employers have no student campus: their campuses are their active partnerships.
  // Using the student lookup filtered every event out ("0 upcoming" with a fair on 30 Dec).
  const partnerCampuses = isRecruiter ? await listActiveEmployerPartnerUniversities(user.id).catch(() => [] as string[]) : []
  const campusConnected = isRecruiter ? partnerCampuses.length > 0 : membership.campusConnected !== false
  const viewerGroup =
    profile?.role === "recruiter" ? "employers" : membership.isAlumni ? "alumni" : "students"

  const { data, error } = await supabase
    .from("campus_events")
    .select("id, title, kind, summary, location, starts_at, university")
    .order("starts_at", { ascending: true })
  const rows = (error || !campusConnected ? [] : data || []).filter((row) => {
    if (isRecruiter) {
      if (!row.university || !partnerCampuses.some((campus) => sameCampus(row.university, campus))) return false
    } else if (!belongsToCampus(row.university, university)) return false
    if (String(row.summary || "").startsWith("INTERNATIONAL_PROGRAM")) return false
    return eventVisibleToViewer(row.summary, { group: viewerGroup, userId: user.id })
  })

  const { data: rsvps } = await supabase.from("campus_event_rsvps").select("event_id").eq("student_id", user.id)
  const going = new Set((rsvps || []).map((r) => r.event_id))
  const isStudent = profile?.role === "student"

  // Seat counts for capacity-limited events (RLS only lets a student see their own RSVPs).
  const countByEvent = new Map<string, number>()
  const limitedIds = rows
    .filter((row) => parseEventSummary(row.summary).meta.registration.capacity !== null)
    .map((row) => row.id)
  if (limitedIds.length) {
    const { data: rsvpRows } = await createAdminClient()
      .from("campus_event_rsvps")
      .select("event_id")
      .in("event_id", limitedIds)
      .limit(20000)
    for (const row of rsvpRows || []) countByEvent.set(row.event_id, (countByEvent.get(row.event_id) || 0) + 1)
  }

  const { upcoming, past: pastRows } = splitByStart(rows)

  const renderList = (list: typeof rows, past: boolean) => (
      <ul className="space-y-3">
        {list.map((row) => {
          const { description, meta } = parseEventSummary(row.summary)
          const registration = registrationState(meta, { count: countByEvent.get(row.id) || 0, startsAt: row.starts_at })
          return (
            <li
              key={row.id}
              id={row.id}
              className="flex scroll-mt-24 flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4 target:ring-2 target:ring-primary"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap gap-2">
                  <StatusBadge value={row.kind} />
                  <StatusBadge value={eventFormatLabel(meta.format)} />
                  {meta.registration.required ? <StatusBadge value="Registration required" /> : null}
                </div>
                <h2 className="font-heading text-lg font-semibold">{row.title}</h2>
                {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
                <p className="text-sm text-muted-foreground">
                  {[row.location, row.starts_at ? formatPkDateTime(row.starts_at) : null].filter(Boolean).join(" · ") ||
                    "Date to be announced"}
                </p>
                {meta.registration.capacity !== null || meta.registration.closesAt ? (
                  <p className="text-[0.8125rem] text-muted-foreground">{registration.label}</p>
                ) : null}
                <AttachmentList attachments={meta.attachments} className="pt-1" />
                {going.has(row.id) ? (
                    <p className="text-sm font-medium text-primary">{past ? "You registered" : humanLabel("going")}</p>
                  ) : null}
              </div>
              {isStudent && !past ? (
                <EventRsvpButton
                  eventId={row.id}
                  going={going.has(row.id)}
                  canRegister={registration.open}
                  closedLabel={registration.label}
                />
              ) : null}
            </li>
          )
        })}
      </ul>
  )

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <DashboardPageHeader
        title={profile?.role === "recruiter" ? "Campus events" : "Career center"}
        description={
          profile?.role === "recruiter"
            ? "Career fairs, employer sessions and workshops at your partner campuses. To take part, message the career office from Partnerships."
            : "Career fairs, employer sessions, and workshops from your career office."
        }
      />
      {profile?.role === "recruiter" ? null : <CareerCenterTabs />}
      {error ? (
        <DashboardEmptyState
          icon={Calendar}
          title="Events aren’t available yet"
          description="Your campus workspace is still being set up. Check back soon, or keep using Discover."
          primaryAction={{ href: "/discover", label: "Go to Discover" }}
        />
      ) : !campusConnected ? (
        <DashboardEmptyState
          icon={Calendar}
          title="Not connected to this career center"
          description="Campus events are unavailable while your partnership with this career office is paused. You can still browse and apply to jobs on Discover."
          primaryAction={{ href: "/discover", label: "Open Discover" }}
        />
      ) : !rows.length ? (
        <DashboardEmptyState
          icon={Calendar}
          title="No events yet"
          description="When your career office publishes a fair or workshop, it will show up here."
          primaryAction={{ href: "/discover", label: "Browse roles" }}
        />
      ) : (
        <div className="space-y-8">
          <section className="space-y-3" aria-labelledby="events-upcoming">
            <h2 id="events-upcoming" className="font-heading text-base font-semibold">
              Upcoming <span className="font-data text-sm text-muted-foreground">{upcoming.length}</span>
            </h2>
            {upcoming.length ? (
              renderList(upcoming, false)
            ) : (
              <p className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                No upcoming events right now. New fairs and workshops will show up here.
              </p>
            )}
          </section>
          {pastRows.length ? (
            <section className="space-y-3" aria-labelledby="events-past">
              <h2 id="events-past" className="font-heading text-base font-semibold text-muted-foreground">
                Past <span className="font-data text-sm">{pastRows.length}</span>
              </h2>
              <div className="opacity-80">{renderList(pastRows, true)}</div>
            </section>
          ) : null}
        </div>
      )}
    </div>
  )
}
