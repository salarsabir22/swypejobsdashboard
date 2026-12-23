import Link from "next/link"
import { notFound } from "next/navigation"
import { Calendar, Github, Globe, GraduationCap, Linkedin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ShareButton } from "@/components/share/ShareButton"
import { ReportBlockMenu } from "@/components/moderation/ReportBlockMenu"
import { ProfileHero } from "@/components/profile/ProfileHero"
import { CareerSections } from "@/components/profile/CareerSections"
import { createAdminClient } from "@/lib/supabase/admin"
import { parseCareerHistory } from "@/lib/profile/career"
import { realProfileLink } from "@/lib/profile/real-link"
import { studentIsAlumni } from "@/lib/jobs/targeting"

/**
 * DEV-72: what people outside SwypeJobs see when the student turned on "Anyone".
 * Only call this after studentProfileView(...) returned "public".
 *
 * Read with the service role (signed-out visitors have no table access), so the row is
 * copied into `publicFields` straight away and nothing else leaves this function: no CV,
 * CGPA, phone, email, cities, intro video, posts or recruiter data.
 */
export async function PublicCandidateProfile({ studentId, viewerId }: { studentId: string; viewerId: string | null }) {
  const admin = createAdminClient()
  const [{ data: profile }, { data: row }] = await Promise.all([
    admin.from("profiles").select("role, full_name, avatar_url, cover_url, bio").eq("id", studentId).maybeSingle(),
    admin.from("student_profiles").select("*").eq("id", studentId).maybeSingle(),
  ])
  if (!profile || profile.role !== "student" || !row) notFound()
  // Re-check the setting on the row we render, in case it was turned off in between.
  if ((row as { public_profile?: boolean | null }).public_profile !== true) notFound()

  const student = publicFields(row as Record<string, unknown>)
  const name = (profile.full_name as string | null) || "Student"
  const alumni = studentIsAlumni(student)
  const school = [student.university, student.degree].filter(Boolean).join(" · ")
  const headline = school || (alumni ? "Alumni" : "Student")
  const links = [
    realProfileLink(student.linkedin_url) && { href: realProfileLink(student.linkedin_url), label: "LinkedIn", icon: Linkedin },
    realProfileLink(student.github_url) && { href: realProfileLink(student.github_url), label: "GitHub", icon: Github },
    realProfileLink(student.portfolio_url) && { href: realProfileLink(student.portfolio_url), label: "Portfolio", icon: Globe },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Linkedin }[]

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <ProfileHero
        userId={studentId}
        name={name}
        headline={headline}
        subline={
          student.graduation_year || alumni ? (
            <div className="flex flex-wrap items-center gap-1.5 font-body text-xs text-muted-foreground">
              {student.graduation_year ? (
                <>
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  Class of {student.graduation_year}
                </>
              ) : null}
              {alumni ? <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">Alumni</span> : null}
            </div>
          ) : null
        }
        avatarUrl={profile.avatar_url as string | null}
        coverUrl={profile.cover_url as string | null}
        editable={false}
        plain={!profile.cover_url}
        actions={
          <>
            <ShareButton path={`/candidates/${studentId}`} title={name} label="Share" />
            {viewerId && viewerId !== studentId ? (
              <ReportBlockMenu currentUserId={viewerId} peerId={studentId} peerName={profile.full_name as string | null} />
            ) : null}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-6">
          {profile.bio ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">About</h2>
                <p className="font-body text-sm leading-relaxed text-muted-foreground">{profile.bio as string}</p>
              </CardContent>
            </Card>
          ) : null}

          {student.university || student.degree || student.graduation_year ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Education</h2>
                <div className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted">
                    <GraduationCap className="h-5 w-5 text-foreground" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-semibold text-foreground">{student.university || "University"}</p>
                    <p className="mt-0.5 font-body text-sm text-muted-foreground">
                      {[student.degree, student.graduation_year ? `Class of ${student.graduation_year}` : null].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <CareerSections career={parseCareerHistory(student)} />

          {student.skills.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {student.skills.map((s) => (
                    <Badge key={s} variant="secondary" className="font-normal">
                      {s}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {student.tools.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Tools</h2>
                <div className="flex flex-wrap gap-2">
                  {student.tools.map((t) => (
                    <Badge key={t} variant="outline" className="font-normal">
                      {t}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="shadow-none">
            <CardContent className="p-5">
              <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Links</h2>
              {links.length > 0 ? (
                <ul className="m-0 list-none space-y-1 p-0">
                  {links.map(({ href, label, icon: Icon }) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-11 items-center gap-2.5 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="font-body text-sm text-muted-foreground">No public links yet.</p>
              )}
            </CardContent>
          </Card>

          {!viewerId ? (
            <Button asChild className="w-full rounded-full">
              <Link href={`/login?next=${encodeURIComponent(`/candidates/${studentId}`)}`}>Sign in to connect</Link>
            </Button>
          ) : null}
        </aside>
      </div>
    </div>
  )
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim() !== "") : []
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value : null
}

/** The only student_profiles fields the public view may use. */
function publicFields(row: Record<string, unknown>) {
  const year = Number(row.graduation_year)
  return {
    university: text(row.university),
    degree: text(row.degree),
    graduation_year: Number.isInteger(year) && year > 0 ? year : null,
    still_enrolled: typeof row.still_enrolled === "boolean" ? row.still_enrolled : null,
    is_alumni: typeof row.is_alumni === "boolean" ? row.is_alumni : null,
    skills: strings(row.skills),
    tools: strings(row.tools),
    work_history: row.work_history,
    projects: row.projects,
    certifications: row.certifications,
    linkedin_url: text(row.linkedin_url),
    github_url: text(row.github_url),
    portfolio_url: text(row.portfolio_url),
  }
}
