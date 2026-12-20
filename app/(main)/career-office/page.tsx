import Link from "next/link"
import { redirect } from "next/navigation"
import { Building2, ChevronRight } from "lucide-react"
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
import { DateTile } from "@/components/dashboard/DateTile"
import { Badge } from "@/components/ui/badge"
import { formatPkTime } from "@/lib/datetime"
import { humanLabel } from "@/lib/status-label"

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
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader
        eyebrow={campus.title}
        title="Career center"
        description={
          isAlumni
            ? "Jobs, events, advising, and mentorship from your career office — for alumni of this campus."
            : "Jobs, internships, events, and advising from your career office."
        }
        action={
          <Button asChild className="rounded-full">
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

      {campusConnected ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="min-w-0 space-y-5">
            <DashboardPanel title="Notices" action={<PanelLink href="/announcements">All notices</PanelLink>}>
              {!campus.announcements.length ? (
                <p className="text-sm text-sj-muted">No notices right now.</p>
              ) : (
                <ul className="-my-4 divide-y divide-sj-line">
                  {campus.announcements.map((row) => {
                    const { text, attachments } = parseAnnouncementBody(row.body)
                    return (
                      <li key={row.id} className="space-y-1.5 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[0.9375rem] font-semibold text-sj-ink">{row.title}</p>
                          {row.requires_ack && !done.has(row.id) ? <Badge variant="warning">Action needed</Badge> : null}
                        </div>
                        <p className="line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-sj-ink-2">{text}</p>
                        <AttachmentList attachments={attachments} />
                        {row.requires_ack ? <AnnouncementAck announcementId={row.id} done={done.has(row.id)} /> : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </DashboardPanel>

            <DashboardPanel
              title="Jobs approved for students"
              description="Your career office checked these before you saw them."
              action={<PanelLink href="/discover">Open Discover</PanelLink>}
            >
              {!campus.jobs.length ? (
                <p className="text-sm text-sj-muted">
                  {university
                    ? "None yet. When your career office picks jobs for your campus, they appear here and in Discover."
                    : "Add your university to see the jobs your career office picked."}
                </p>
              ) : (
                <ul className="-my-4 divide-y divide-sj-line">
                  {campus.jobs.map((job: StudentCampusJob) => (
                    <li key={job.id} className="flex items-center justify-between gap-4 py-3.5">
                      <div className="min-w-0">
                        <p className="text-[0.9375rem] font-semibold text-sj-ink">{job.title}</p>
                        <p className="text-[0.8125rem] text-sj-muted">
                          {[
                            job.company,
                            job.is_remote ? "Remote" : job.location,
                            job.job_type ? humanLabel(job.job_type) : null,
                            job.collection,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      <Button asChild size="sm" variant="outline" className="shrink-0 rounded-full">
                        <Link href={`/jobs/${job.id}`} aria-label={`View ${job.title}`}>
                          View
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </DashboardPanel>
          </div>

          <aside className="min-w-0 space-y-5">
            <DashboardPanel title="Coming up" action={<PanelLink href="/events">All events</PanelLink>}>
              {!campus.events.length ? (
                <p className="text-sm text-sj-muted">No upcoming events yet.</p>
              ) : (
                <ul className="-my-4 divide-y divide-sj-line">
                  {campus.events.map((row) => (
                    <li key={row.id} className="flex gap-3 py-4">
                      <DateTile value={row.starts_at} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <p className="text-sm font-semibold text-sj-ink">{row.title}</p>
                          <p className="text-[0.8125rem] text-sj-muted">
                            {[row.location, row.starts_at ? formatPkTime(row.starts_at) : "Date to be announced"]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <EventRsvpButton eventId={row.id} going={going.has(row.id)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </DashboardPanel>

            <nav aria-label="Career center services" className="overflow-hidden rounded-2xl border border-sj-line bg-white">
              <ul className="divide-y divide-sj-line">
                {[
                  { href: "/appointments", label: "Talk to an advisor", hint: "Book a time with your career office" },
                  { href: "/opportunities", label: "Study abroad", hint: "Exchanges, degrees and scholarships" },
                  isAlumni
                    ? { href: "/mentorship", label: "Mentorship", hint: "Help students from your campus" }
                    : { href: "/internships", label: "Internship credit", hint: "Log a role for your career office to verify" },
                ].map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-sj-lav-2">
                      <span>
                        <span className="block text-sm font-semibold text-sj-ink">{item.label}</span>
                        <span className="block text-[0.8125rem] text-sj-muted">{item.hint}</span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-sj-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>
        </div>
      ) : null}
    </div>
  )
}

function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline sm:min-h-0">
      {children}
    </Link>
  )
}
