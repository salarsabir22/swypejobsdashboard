import { createClient } from "@/lib/supabase/server"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ShareButton } from "@/components/share/ShareButton"
import { ProfileViewTracker } from "@/components/profile/ProfileViewTracker"
import { ReportBlockMenu } from "@/components/moderation/ReportBlockMenu"
import { ArrowLeft, Calendar, FileText, Github, Globe, GraduationCap, Linkedin, Mail, MessageCircle, Phone } from "lucide-react"
import { ProfilePosts } from "@/components/feed/ProfilePosts"
import { ProfileHero } from "@/components/profile/ProfileHero"
import { profileSharePath } from "@/lib/share/profile-path"
import { signedStorageUrl } from "@/lib/storage/signed-url"
import { currentRole, formatWorkDates, parseCareerHistory, WORK_KIND_LABEL, WORK_MODE_LABEL } from "@/lib/profile/career"
import { studentIsAlumni } from "@/lib/jobs/targeting"
import type { UserRole } from "@/types"
import { createAdminClient } from "@/lib/supabase/admin"
import { sameCampus } from "@/lib/jobs/curation"
import { writeCampusAudit } from "@/lib/campus/access"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { ResumePreview } from "@/components/resume/ResumePreview"

export default async function CandidatePublicPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ job?: string }>
}) {
  const { id } = await params
  const { job: jobId } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle()

  if (!profile || profile.role !== "student") notFound()

  const { data: student } = await supabase.from("student_profiles").select("*").eq("id", id).maybeSingle()
  const { data: viewer } = user
    ? await supabase.from("profiles").select("id, role, full_name, avatar_url, bio").eq("id", user.id).maybeSingle()
    : { data: null }
  const isRecruiter = viewer?.role === "recruiter"
  const isOwner = user?.id === id
  const { data: recruiterRow } = isRecruiter && user
    ? await supabase.from("recruiter_profiles").select("is_approved").eq("id", user.id).maybeSingle()
    : { data: null }
  // CDC super admin (campus director, or platform admin) can open the CV of any student on their campus.
  const { data: staffRow } =
    user && !isOwner && viewer?.role !== "recruiter"
      ? await supabase.from("campus_staff").select("university, staff_role").eq("user_id", user.id).maybeSingle()
      : { data: null }
  // The site promises only verified employers and the career office see a profile. A shared link
  // used to open it for anyone; now a signed-out visitor is asked to sign in, and other students
  // can't open it.
  if (!user) redirect(`/login?next=${encodeURIComponent(`/candidates/${id}${jobId ? `?job=${jobId}` : ""}`)}`)
  if (!isOwner && !isRecruiter && viewer?.role !== "admin" && viewer?.role !== "university" && !staffRow) notFound()
  const isCdcSuperAdmin =
    viewer?.role === "admin" ||
    (staffRow?.staff_role === "director" && sameCampus(staffRow.university, student?.university))
  const canSeeResume = isOwner || recruiterRow?.is_approved === true || isCdcSuperAdmin
  const resumeHref = canSeeResume
    ? await signedStorageUrl(isCdcSuperAdmin ? createAdminClient() : supabase, "resumes", student?.resume_url)
    : null
  const builtResume = isCdcSuperAdmin ? parseResumeLibrary(student?.resume_document)[0] || null : null
  if (isCdcSuperAdmin && user) {
    await writeCampusAudit(user.id, "student_cv_view", "student", id, {
      university: student?.university || null,
      source: resumeHref ? "upload" : builtResume ? "builder" : "none",
    }).catch(() => undefined)
  }

  let hasMatch = false
  let chatHref: string | null = null
  if (isRecruiter && user) {
    let matchQuery = supabase
      .from("matches")
      .select("id, conversations(id)")
      .eq("recruiter_id", user.id)
      .eq("student_id", id)
    if (jobId) matchQuery = matchQuery.eq("job_id", jobId)
    const { data: match } = await matchQuery.order("created_at", { ascending: false }).limit(1).maybeSingle()
    const convRaw = match?.conversations as { id?: string } | { id?: string }[] | null | undefined
    const conv = Array.isArray(convRaw) ? convRaw[0] : convRaw
    chatHref = conv?.id ? `/chat/${conv.id}` : match?.id ? `/chat/${match.id}` : null

    // Any match on this candidate (regardless of job) unlocks direct contact details.
    if (!match) {
      const { data: otherMatch } = await supabase
        .from("matches")
        .select("id")
        .eq("recruiter_id", user.id)
        .eq("student_id", id)
        .limit(1)
        .maybeSingle()
      hasMatch = Boolean(otherMatch)
    } else {
      hasMatch = true
    }
  }

  const canSeeContact = isOwner || (recruiterRow?.is_approved === true && hasMatch)
  const contactPhone = canSeeContact ? (student?.phone as string | null | undefined) || null : null
  const contactEmail = canSeeContact ? (student?.personal_email as string | null | undefined) || null : null

  const links = [
    student?.linkedin_url && { href: student.linkedin_url, label: "LinkedIn", icon: Linkedin },
    student?.github_url && { href: student.github_url, label: "GitHub", icon: Github },
    student?.portfolio_url && { href: student.portfolio_url, label: "Portfolio", icon: Globe },
    resumeHref && { href: resumeHref, label: "Resume", icon: FileText },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Linkedin }[]

  const school = [student?.university, student?.degree].filter(Boolean).join(" · ")
  const name = profile.full_name || "Candidate"
  const alumni = studentIsAlumni(student)
  const nowRole = alumni ? currentRole(parseCareerHistory(student).work) : null
  const headline =
    (alumni && nowRole ? [nowRole.position, nowRole.name].filter(Boolean).join(" at ") : "") ||
    school ||
    (alumni ? "Alumni" : "Student")

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {isRecruiter ? <ProfileViewTracker studentId={id} /> : null}

      {isRecruiter ? (
        <Button asChild variant="ghost" size="sm" className="-ml-2 h-8 rounded-full px-2 text-muted-foreground">
          <Link href="/discover">
            <ArrowLeft className="h-4 w-4" />
            Discover
          </Link>
        </Button>
      ) : null}

      <ProfileHero
        userId={id}
        name={name}
        headline={headline}
        subline={
          student?.graduation_year || alumni ? (
            <p className="flex flex-wrap items-center gap-1.5 font-body text-xs text-muted-foreground">
              {student?.graduation_year ? (
                <>
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  Class of {student.graduation_year}
                </>
              ) : null}
              {alumni ? (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">Alumni</span>
              ) : null}
              {alumni && student?.mentorship_opt_in ? (
                <span className="rounded-full border border-border px-2 py-0.5">Open to mentoring</span>
              ) : null}
            </p>
          ) : null
        }
        avatarUrl={profile.avatar_url}
        coverUrl={profile.cover_url}
        editable={isOwner}
        actions={
          <>
            {chatHref ? (
              <Button asChild size="sm" className="rounded-full">
                <Link href={chatHref}>
                  <MessageCircle className="h-4 w-4" />
                  Open chat
                </Link>
              </Button>
            ) : null}
            <ShareButton path={`/candidates/${id}`} title={name} label="Share" />
            {user && user.id !== id ? (
              <ReportBlockMenu currentUserId={user.id} peerId={id} peerName={profile.full_name} />
            ) : null}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-6">
          {isCdcSuperAdmin ? (
            <Card className="shadow-none">
              <CardContent className="space-y-3 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-heading text-sm font-semibold">
                    <FileText className="h-4 w-4" />
                    CV
                  </h2>
                  {resumeHref ? (
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <a href={resumeHref} target="_blank" rel="noopener noreferrer">
                        Open / download
                      </a>
                    </Button>
                  ) : null}
                </div>
                {resumeHref ? (
                  <iframe
                    src={resumeHref}
                    title={`${name} CV`}
                    className="h-[70vh] w-full rounded-xl border border-border bg-muted"
                  />
                ) : builtResume ? (
                  <div className="space-y-2">
                    <p className="text-[0.8125rem] text-muted-foreground">
                      Built in the SwypeJobs resume builder · {builtResume.title}
                    </p>
                    <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-border p-4">
                      <ResumePreview resume={builtResume.resume} />
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No CV on file yet. Students without a CV are prompted to upload one before they can apply.
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground">Visible to CDC super admins. Each view is recorded in the activity log.</p>
              </CardContent>
            </Card>
          ) : null}
          {profile.profile_video_url ? (
            <div className="overflow-hidden rounded-2xl border border-border bg-black">
              <video src={profile.profile_video_url} controls playsInline className="aspect-video w-full" />
            </div>
          ) : null}

          {profile.bio ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-2 font-heading text-sm font-semibold">About</h2>
                <p className="font-body text-sm leading-relaxed text-muted-foreground">{profile.bio}</p>
              </CardContent>
            </Card>
          ) : null}

          {student?.university || student?.degree || student?.graduation_year ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-heading text-sm font-semibold">Education</h2>
                <div className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted">
                    <GraduationCap className="h-5 w-5 text-foreground" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-semibold text-foreground">
                      {student?.university || "University"}
                    </p>
                    <p className="mt-0.5 font-body text-sm text-muted-foreground">
                      {[student?.degree, student?.graduation_year ? `Class of ${student.graduation_year}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {(() => {
            const career = parseCareerHistory(student)
            if (!career.work.length && !career.projects.length && !career.certifications.length) return null
            return (
              <Card className="shadow-none">
                <CardContent className="space-y-5 p-5 sm:p-6">
                  {career.work.length ? (
                    <div>
                      <h2 className="mb-3 font-heading text-sm font-semibold">Experience</h2>
                      <ul className="space-y-3">
                        {career.work.map((w) => (
                          <li key={w.id}>
                            <p className="font-heading text-sm font-semibold">
                              {w.position}
                              <span className="font-normal text-muted-foreground"> · {w.name}</span>
                            </p>
                            <p className="mt-0.5 font-body text-xs text-muted-foreground">
                              {[
                                WORK_KIND_LABEL[w.kind],
                                formatWorkDates(w),
                                w.location,
                                w.workMode ? WORK_MODE_LABEL[w.workMode] : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            {w.summary ? <p className="mt-1 font-body text-sm text-foreground/90">{w.summary}</p> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {career.projects.length ? (
                    <div>
                      <h2 className="mb-3 font-heading text-sm font-semibold">Projects</h2>
                      <ul className="space-y-2">
                        {career.projects.map((p) => (
                          <li key={p.id}>
                            {p.url ? (
                              <a href={p.url} target="_blank" rel="noopener noreferrer" className="font-heading text-sm font-semibold text-primary hover:underline">
                                {p.name}
                              </a>
                            ) : (
                              <p className="font-heading text-sm font-semibold">{p.name}</p>
                            )}
                            {p.description ? <p className="font-body text-sm text-muted-foreground">{p.description}</p> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {career.certifications.length ? (
                    <div>
                      <h2 className="mb-3 font-heading text-sm font-semibold">Certifications</h2>
                      <div className="flex flex-wrap gap-2">
                        {career.certifications.map((c) => (
                          <Badge key={c.id} variant="outline" className="font-normal">
                            {c.name}
                            {c.issuer ? <span className="text-muted-foreground"> · {c.issuer}</span> : null}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            )
          })()}

          {student?.skills?.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-heading text-sm font-semibold">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {student.skills.map((s: string) => (
                    <Badge key={s} variant="secondary" className="font-normal">
                      {s}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {Array.isArray(student?.tools) && student.tools.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-heading text-sm font-semibold">Tools</h2>
                <div className="flex flex-wrap gap-2">
                  {(student.tools as string[]).map((t) => (
                    <Badge key={t} variant="outline" className="font-normal">
                      {t}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}

          <ProfilePosts
            profileUserId={id}
            headline={headline}
            currentUser={
              user && viewer
                ? {
                    id: user.id,
                    fullName: viewer.full_name || "You",
                    avatarUrl: viewer.avatar_url,
                    role: (viewer.role as UserRole) || "student",
                    headline: null,
                    bio: viewer.bio,
                    profilePath: profileSharePath(viewer.role, user.id),
                  }
                : null
            }
          />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          {contactPhone || contactEmail ? (
            <Card className="shadow-none">
              <CardContent className="p-5">
                <h2 className="mb-3 font-heading text-sm font-semibold">Contact</h2>
                <ul className="m-0 list-none space-y-1 p-0">
                  {contactPhone ? (
                    <li>
                      <a
                        href={`tel:${contactPhone}`}
                        className="flex items-center gap-2.5 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
                      >
                        <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{contactPhone}</span>
                      </a>
                    </li>
                  ) : null}
                  {contactEmail ? (
                    <li>
                      <a
                        href={`mailto:${contactEmail}`}
                        className="flex items-center gap-2.5 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
                      >
                        <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{contactEmail}</span>
                      </a>
                    </li>
                  ) : null}
                </ul>
                <p className="mt-2 px-2 font-body text-[11px] leading-relaxed text-muted-foreground">
                  {isOwner
                    ? "Only you and recruiters you match with see this."
                    : "Shared because you matched with this candidate."}
                </p>
              </CardContent>
            </Card>
          ) : null}

          <Card className="shadow-none">
            <CardContent className="p-5">
              <h2 className="mb-3 font-heading text-sm font-semibold">Credentials</h2>
              {links.length > 0 ? (
                <ul className="m-0 list-none space-y-1 p-0">
                  {links.map(({ href, label, icon: Icon }) => (
                    <li key={label}>
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2.5 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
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

          {!user ? (
            <Button asChild className="w-full rounded-full">
              <Link href={`/login?next=${encodeURIComponent(`/candidates/${id}`)}`}>Sign in to connect</Link>
            </Button>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
