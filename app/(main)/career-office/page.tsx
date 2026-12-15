import Link from "next/link"
import { redirect } from "next/navigation"
import { Briefcase, Building2, Calendar, Handshake, Megaphone } from "lucide-react"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import {
  canonicalizeUniversity,
  loadStudentCampus,
  readStudentCampusMembership,
  type StudentCampusJob,
} from "@/lib/campus/student-campus"
import { EventRsvpButton } from "@/components/portal/EventRsvpButton"
import { AnnouncementAck } from "@/components/portal/AnnouncementAck"
import { AttachmentList } from "@/components/campus/AttachmentList"
import { parseAnnouncementBody } from "@/lib/campus/attachments"
import { Button } from "@/components/ui/button"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { DashboardPanel } from "@/components/dashboard/DashboardPanel"
import { StatusBadge } from "@/components/ui/status-badge"
import { formatPkDateTime } from "@/lib/datetime"

export const dynamic = "force-dynamic"

export default async function StudentCareerOfficePage() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect("/login?next=/career-office")

  const shell = await loadAppShellUser(true)
  if (shell.role === "university") redirect("/campus")
  if (shell.role === "recruiter") redirect("/partnerships")

  const [membership, rsvpsRes, acksRes] = await Promise.all([
    readStudentCampusMembership(supabase, user),
    supabase.from("campus_event_rsvps").select("event_id").eq("student_id", user.id).limit(80),
    supabase.from("announcement_acks").select("announcement_id").eq("user_id", user.id).limit(100),
  ])
  const university = canonicalizeUniversity(membership.university || shell.university) || null
  const isAlumni = membership.isAlumni || Boolean(shell.isAlumni)
  const campusConnected = membership.campusConnected !== false
  const campus = await loadStudentCampus(supabase, {
    userId: user.id,
    university,
    isAlumni,
    campusConnected,
  })

  const going = new Set((rsvpsRes.data || []).map((r) => r.event_id))
  const done = new Set((acksRes.data || []).map((a) => a.announcement_id))

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <DashboardPageHeader
        eyebrow={campus.title}
        title="Career center"
        description={
          isAlumni
            ? "Jobs, events, advising, and mentorship from your career office — for alumni of this campus."
            : "Jobs, internships, events, and advising from your career office."
        }
        action={
          <Button asChild>
            <Link href="/appointments">Book advising</Link>
          </Button>
        }
      />
      <CareerCenterTabs alumni={isAlumni} />

      {!university ? (
        <DashboardEmptyState
          icon={Building2}
          title="Add your university"
          description="Finish education onboarding so we can show your career office’s events, notices, and campus jobs."
          primaryAction={{ href: "/onboarding", label: "Complete education" }}
        />
      ) : !campusConnected ? (
        <DashboardEmptyState
          icon={Building2}
          title="Not connected to this career center"
          description="Your SwypeJobs account still works for Discover and applications. Campus curated jobs, events, and advising from this career office are unavailable until they restore the partnership."
          primaryAction={{ href: "/discover", label: "Open Discover" }}
        />
      ) : null}

      {/* Phones: the tab row above already links to these, so skip the cards. */}
      {campusConnected ? (
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 lg:grid-cols-5">
        {[
          { href: "/discover", label: "Curated jobs", icon: Briefcase },
          { href: "/events", label: "Events", icon: Calendar },
          { href: "/announcements", label: "Announcements", icon: Megaphone },
          { href: "/appointments", label: "Advising", icon: Handshake },
          { href: isAlumni ? "/mentorship" : "/internships", label: isAlumni ? "Mentorship" : "Internships", icon: Building2 },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex min-h-11 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-medium hover:bg-sj-lav-2"
          >
            <item.icon className="size-4 shrink-0" aria-hidden />
            {item.label}
          </Link>
        ))}
      </div>
      ) : null}

      {campusConnected ? (
      <>
      <DashboardPanel
        title="Campus curated jobs"
        description="Roles your career office approved for this campus. Open Discover to swipe them."
        badge={campus.jobs.length ? String(campus.jobs.length) : undefined}
      >
        {!campus.jobs.length ? (
          <p className="text-sm text-muted-foreground">
            {university
              ? "No curated roles yet. When CDC adds a collection, those jobs appear here and in Discover."
              : "Add your university to see jobs your career office has curated."}
          </p>
        ) : (
          <ul className="space-y-3">
            {campus.jobs.map((job: StudentCampusJob) => (
              <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-4 py-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {job.job_type ? <StatusBadge value={job.job_type} /> : null}
                    {job.collection ? <span className="text-xs font-medium text-primary">{job.collection}</span> : null}
                  </div>
                  <p className="font-medium">{job.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {[job.company, job.is_remote ? "Remote" : job.location].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/jobs/${job.id}`}>View</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-sm">
          <Link href="/discover" className="inline-flex min-h-11 items-center text-primary hover:underline">
            Open Discover
          </Link>
        </p>
      </DashboardPanel>

      <DashboardPanel title="Upcoming events" description="Fairs, workshops, and employer sessions from your career office.">
        {!campus.events.length ? (
          <p className="text-sm text-muted-foreground">No upcoming events yet. Check back when the career office publishes one.</p>
        ) : (
          <ul className="space-y-3">
            {campus.events.map((row) => (
              <li key={row.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border px-4 py-3">
                <div className="min-w-0 space-y-1">
                  {row.kind ? <StatusBadge value={row.kind} /> : null}
                  <p className="font-medium">{row.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {[row.location, row.starts_at ? formatPkDateTime(row.starts_at) : null]
                      .filter(Boolean)
                      .join(" · ") || "Date to be announced"}
                  </p>
                </div>
                <EventRsvpButton eventId={row.id} going={going.has(row.id)} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-sm">
          <Link href="/events" className="inline-flex min-h-11 items-center text-primary hover:underline">
            All events
          </Link>
        </p>
      </DashboardPanel>

      <DashboardPanel title="Announcements" description="Notices from your career office.">
        {!campus.announcements.length ? (
          <p className="text-sm text-muted-foreground">No notices right now.</p>
        ) : (
          <ul className="space-y-3">
            {campus.announcements.map((row) => (
              <li key={row.id} className="space-y-2 rounded-xl border border-border px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="font-medium">{row.title}</p>
                  {row.requires_ack ? <AnnouncementAck announcementId={row.id} done={done.has(row.id)} /> : null}
                </div>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{parseAnnouncementBody(row.body).text}</p>
                <AttachmentList attachments={parseAnnouncementBody(row.body).attachments} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-sm">
          <Link href="/announcements" className="inline-flex min-h-11 items-center text-primary hover:underline">
            All announcements
          </Link>
        </p>
      </DashboardPanel>
      </>
      ) : null}
    </div>
  )
}
