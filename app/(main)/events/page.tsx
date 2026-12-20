import { listActiveEmployerPartnerUniversities } from "@/lib/campus/partnership"
import { sameCampus } from "@/lib/jobs/curation"
import Link from "next/link"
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
import { DateTile } from "@/components/dashboard/DateTile"
import { Button } from "@/components/ui/button"
import { FilterPills } from "@/components/dashboard/FilterPills"
import { cn } from "@/lib/utils"
import { humanLabel } from "@/lib/status-label"
import { formatPkWeekdayDateTime } from "@/lib/datetime"

/** Started events move to Past (most recent first) and lose the RSVP button (QA FEAT-5). */
function splitByStart<T extends { starts_at: string | null }>(rows: T[], now = Date.now()) {
  const started = (row: T) => Boolean(row.starts_at && new Date(row.starts_at).getTime() <= now)
  return { upcoming: rows.filter((row) => !started(row)), past: rows.filter(started).reverse() }
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const showPast = (await searchParams).show === "past"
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

  const myEvents = upcoming.filter((row) => going.has(row.id))

  const renderList = (list: typeof rows, past: boolean) => (
    <ul className="divide-y divide-sj-line overflow-hidden rounded-2xl border border-sj-line bg-white">
      {list.map((row) => {
        const { description, meta } = parseEventSummary(row.summary)
        const registration = registrationState(meta, { count: countByEvent.get(row.id) || 0, startsAt: row.starts_at })
        return (
          <li
            key={row.id}
            id={row.id}
            className="flex scroll-mt-24 flex-wrap items-start gap-4 px-5 py-4 target:bg-sj-lav-2 target:ring-2 target:ring-inset target:ring-primary sm:flex-nowrap"
          >
            <DateTile value={row.starts_at} muted={past} />
            <div className="min-w-0 flex-1 basis-48 space-y-1">
              <h3 className="text-[0.9375rem] font-semibold text-sj-ink">{row.title}</h3>
              <p className="text-[0.8125rem] text-sj-muted">
                {[
                  isRecruiter ? row.university : null,
                  row.kind ? humanLabel(row.kind) : null,
                  eventFormatLabel(meta.format),
                  row.location,
                  row.starts_at ? formatPkWeekdayDateTime(row.starts_at) : "Date to be announced",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {description ? <p className="max-w-2xl text-sm leading-relaxed text-sj-ink-2">{description}</p> : null}
              {!past && (meta.registration.required || meta.registration.capacity !== null || meta.registration.closesAt) ? (
                <p className="text-[0.8125rem] text-sj-muted">
                  {[
                    meta.registration.required ? "Registration required" : null,
                    meta.registration.capacity !== null || meta.registration.closesAt ? registration.label : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
              <AttachmentList attachments={meta.attachments} className="pt-1" />
              {past && going.has(row.id) ? <p className="text-[0.8125rem] font-semibold text-sj-ink-2">You registered</p> : null}
            </div>
            {isStudent && !past ? (
              <div className="shrink-0 max-sm:pl-16">
                <EventRsvpButton
                  eventId={row.id}
                  going={going.has(row.id)}
                  canRegister={registration.open}
                  closedLabel={registration.label}
                />
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader
        title={profile?.role === "recruiter" ? "Campus events" : "Career center"}
        description={
          profile?.role === "recruiter"
            ? "Fairs and info sessions at your partner schools. To take part, contact that school’s career office."
            : "Career fairs, employer sessions, and workshops from your career office."
        }
        action={
          isRecruiter ? (
            <Button asChild variant="outline" className="h-11 sm:h-9">
              <Link href="/partnerships">Campus partners</Link>
            </Button>
          ) : undefined
        }
      />
      {profile?.role === "recruiter" ? null : <CareerCenterTabs alumni={membership.isAlumni} />}
      {error ? (
        <DashboardEmptyState
          icon={Calendar}
          title="Events aren’t available yet"
          description={
            isRecruiter
              ? "We couldn’t load campus events. Check back soon."
              : "Your campus workspace is still being set up. Check back soon, or keep using Discover."
          }
          primaryAction={isRecruiter ? { href: "/partnerships", label: "Campus partners" } : { href: "/discover", label: "Go to Discover" }}
        />
      ) : !campusConnected ? (
        <DashboardEmptyState
          icon={Calendar}
          title={isRecruiter ? "No partner campuses yet" : "Not connected to this career center"}
          description={
            isRecruiter
              ? "Events from a school show up here once its career office accepts you as a partner."
              : "Campus events are unavailable while your partnership with this career office is paused. You can still browse and apply to jobs on Discover."
          }
          primaryAction={isRecruiter ? { href: "/partnerships", label: "Ask to partner" } : { href: "/discover", label: "Open Discover" }}
        />
      ) : !rows.length ? (
        <DashboardEmptyState
          icon={Calendar}
          title="No events yet"
          description={
            isRecruiter
              ? "When a partner school invites employers to a fair or session, it will show up here."
              : "When your career office publishes a fair or workshop, it will show up here."
          }
          primaryAction={isRecruiter ? undefined : { href: "/discover", label: "Browse roles" }}
        />
      ) : isRecruiter ? (
        <div className="space-y-4">
          <FilterPills
            label="Events"
            current={showPast ? "past" : "upcoming"}
            items={[
              { id: "upcoming", label: "Upcoming", count: upcoming.length, href: "/events" },
              { id: "past", label: "Past", count: pastRows.length, href: "/events?show=past" },
            ]}
          />
          {(showPast ? pastRows : upcoming).length ? (
            renderList(showPast ? pastRows : upcoming, showPast)
          ) : (
            <p className="rounded-2xl border border-dashed border-sj-line-2 p-5 text-sm text-sj-muted">
              {showPast ? "No past events yet." : "No upcoming events right now. New fairs and sessions will show up here."}
            </p>
          )}
        </div>
      ) : (
        <div className={cn("grid items-start gap-6", isStudent && "lg:grid-cols-[minmax(0,1fr)_17rem]")}>
          <div className="min-w-0 space-y-8">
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
              {renderList(pastRows, true)}
            </section>
          ) : null}
          </div>
          {isStudent ? (
            <aside className="space-y-3 rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="my-events">
              <h2 id="my-events" className="font-heading text-base font-semibold">
                My events
              </h2>
              {myEvents.length ? (
                <ul className="space-y-3">
                  {myEvents.map((row) => (
                    <li key={row.id}>
                      <a href={`#${row.id}`} className="text-sm font-semibold text-sj-ink hover:underline">
                        {row.title}
                      </a>
                      <p className="text-[0.8125rem] text-sj-muted">
                        {row.starts_at ? formatPkWeekdayDateTime(row.starts_at) : "Date to be announced"}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-sj-muted">Register for an event and it will be listed here.</p>
              )}
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href="/calendar">Open calendar</Link>
              </Button>
            </aside>
          ) : null}
        </div>
      )}
    </div>
  )
}
