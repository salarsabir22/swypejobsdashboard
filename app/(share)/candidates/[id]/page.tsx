import { createClient } from "@/lib/supabase/server"
import { notFound } from "next/navigation"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ShareButton } from "@/components/share/ShareButton"
import { ProfileViewTracker } from "@/components/profile/ProfileViewTracker"
import { ReportBlockMenu } from "@/components/moderation/ReportBlockMenu"
import { BackLink } from "@/components/nav/BackLink"
import { ArrowLeft, BadgeCheck, Calendar, Lock, Check, Eye, FileText, Github, Globe, GraduationCap, Linkedin, Mail, MessageCircle, Minus, Phone } from "lucide-react"
import { ApplicationAnswersList } from "@/components/jobs/ApplicationAnswersList"
import { CandidateDecision } from "@/components/candidates/CandidateDecision"
import { CandidateNotes } from "@/components/candidates/CandidateNotes"
import { PIPELINE_LABEL, effectiveStage, skillOverlap } from "@/lib/match/fit"
import { formatPkShortDate } from "@/lib/datetime"
import { realProfileLink } from "@/lib/profile/real-link"
import { cn } from "@/lib/utils"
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
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { studentProfileAccess, type ProfileAccess } from "@/lib/profile/profile-access"

/**
 * DEV-56: open the CV preview at page width, without the PDF viewer's thumbnail strip and
 * toolbar. Browsers that ignore these settings show the PDF as before.
 */
function pdfPreviewSrc(href: string) {
  return `${href.split("#")[0]}#toolbar=0&navpanes=0&view=FitH`
}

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
  // DEV-39: the site promises only verified employers (and the career office) see a profile. Check
  // before reading anything about the student, so a shared link shows nothing to anyone else.
  const access = studentProfileAccess({
    viewerId: user?.id,
    studentId: id,
    viewerRole: viewer?.role,
    recruiterApproved: recruiterRow?.is_approved,
    isCampusStaff: Boolean(staffRow),
  })
  if (!access.ok) {
    const next = `/candidates/${id}${jobId ? `?job=${encodeURIComponent(jobId)}` : ""}`
    return <ProfileGate reason={access.reason} next={next} />
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle()

  if (!profile || profile.role !== "student") notFound()

  const { data: student } = await supabase.from("student_profiles").select("*").eq("id", id).maybeSingle()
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
  let matchId: string | null = null
  let matchNotes = ""
  let stageLabel: string | null = null
  // The job this candidate is being looked at for. Only the recruiter's own job counts.
  let reviewJob: { id: string; title: string; required_skills?: string[] | null; screening_questions?: unknown } | null = null
  let appliedAt: string | null = null
  let decision: "right" | "left" | null = null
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
    matchId = match?.id ?? null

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

    const [detailRes, jobRes] = await Promise.all([
      matchId ? supabase.from("matches").select("*").eq("id", matchId).maybeSingle() : Promise.resolve({ data: null }),
      jobId
        ? supabase.from("jobs").select("*").eq("id", jobId).eq("recruiter_id", user.id).maybeSingle()
        : Promise.resolve({ data: null }),
    ])
    const detail = detailRes.data as {
      recruiter_notes?: string | null
      pipeline_status?: string | null
      is_shortlisted?: boolean | null
    } | null
    matchNotes = detail?.recruiter_notes || ""
    reviewJob = jobRes.data
    if (reviewJob) {
      if (detail) stageLabel = PIPELINE_LABEL[effectiveStage(detail)]
      const [{ data: application }, { data: swipe }] = await Promise.all([
        supabase
          .from("job_swipes")
          .select("created_at")
          .eq("job_id", reviewJob.id)
          .eq("student_id", id)
          .eq("direction", "right")
          .limit(1)
          .maybeSingle(),
        supabase
          .from("candidate_swipes")
          .select("direction")
          .eq("recruiter_id", user.id)
          .eq("job_id", reviewJob.id)
          .eq("student_id", id)
          .limit(1)
          .maybeSingle(),
      ])
      appliedAt = (application?.created_at as string | undefined) ?? null
      decision = swipe?.direction === "right" || swipe?.direction === "left" ? swipe.direction : null
    }
  }

  const canSeeContact = isOwner || (recruiterRow?.is_approved === true && hasMatch)
  const contactPhone = canSeeContact ? (student?.phone as string | null | undefined) || null : null
  const contactEmail = canSeeContact ? (student?.personal_email as string | null | undefined) || null : null

  const links = [
    realProfileLink(student?.linkedin_url) && { href: realProfileLink(student?.linkedin_url), label: "LinkedIn", icon: Linkedin },
    realProfileLink(student?.github_url) && { href: realProfileLink(student?.github_url), label: "GitHub", icon: Github },
    realProfileLink(student?.portfolio_url) && { href: realProfileLink(student?.portfolio_url), label: "Portfolio", icon: Globe },
    // Employers and the career office get the CV in its own card.
    isOwner && resumeHref && { href: resumeHref, label: "Resume", icon: FileText },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Linkedin }[]

  const school = [student?.university, student?.degree].filter(Boolean).join(" · ")
  const name = profile.full_name || "Candidate"
  const alumni = studentIsAlumni(student)
  const nowRole = alumni ? currentRole(parseCareerHistory(student).work) : null
  const headline =
    (alumni && nowRole ? [nowRole.position, nowRole.name].filter(Boolean).join(" at ") : "") ||
    school ||
    (alumni ? "Alumni" : "Student")

  const asked = (reviewJob?.required_skills || []).filter(Boolean)
  const matchedSkills = skillOverlap(asked, student?.skills)
  const matchedSet = new Set(matchedSkills)
  const cities = ((student?.preferred_locations as string[] | null | undefined) || []).filter(Boolean)
  const interests = ((student?.preferred_job_categories as string[] | null | undefined) || []).filter(Boolean)
  const cgpa = Number(student?.cgpa) > 0 ? Number(student?.cgpa).toFixed(2) : null
  const facts = [
    cgpa ? { label: "CGPA", value: cgpa } : null,
    student?.graduation_year ? { label: alumni ? "Graduated" : "Graduates", value: String(student.graduation_year) } : null,
    cities.length ? { label: cities.length > 1 ? "Preferred cities" : "Preferred city", value: cities.slice(0, 3).join(", ") } : null,
    interests.length ? { label: "Interested in", value: interests.slice(0, 3).join(", ") } : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null)
  const cvIsPdf = /\.pdf$/i.test(String(student?.resume_url || "").split("?")[0])
  const showRecruiterCv = isRecruiter && recruiterRow?.is_approved === true
  const isStaff = !isOwner && !isRecruiter && (viewer?.role === "university" || Boolean(staffRow))
  const sharedWithEmployer = isRecruiter
    ? [
        { on: true, label: "Profile and skills" },
        !showRecruiterCv
          ? { on: false, label: "CV, once your company is verified" }
          : { on: Boolean(resumeHref), label: resumeHref ? "CV" : "No CV uploaded yet" },
        { on: Boolean(cgpa), label: cgpa ? "CGPA" : "CGPA not added" },
        contactPhone || contactEmail
          ? { on: true, label: contactPhone && contactEmail ? "Phone and email" : contactPhone ? "Phone number" : "Email" }
          : { on: false, label: hasMatch ? "No phone or email to show" : "Phone and email, once you’re connected" },
      ]
    : []
  const backHref = isRecruiter
    ? reviewJob || !hasMatch
      ? { href: "/discover", label: "Candidates" }
      : { href: "/matches", label: "Pipeline" }
    : isStaff
      ? { href: "/campus/people", label: "People" }
      : null

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {isRecruiter ? <ProfileViewTracker studentId={id} /> : null}

      {isOwner ? (
        // DEV-38: "Preview as employer" lands here; keep a way back in view the whole time.
        <div
          role="status"
          className="sticky top-14 z-30 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sj-violet/30 bg-sj-lav px-4 py-3 shadow-sm lg:top-4"
        >
          <p className="flex items-center gap-2 text-sm font-medium text-sj-ink">
            <Eye className="size-4 shrink-0 text-sj-violet-deep" aria-hidden />
            You&rsquo;re previewing your profile the way a verified employer sees it.
          </p>
          <Button asChild size="sm" className="h-11 sm:h-9">
            <Link href="/profile" replace>
              <ArrowLeft aria-hidden />
              Exit preview
            </Link>
          </Button>
        </div>
      ) : null}

      {backHref ? (
        <BackLink
          fallbackHref={backHref.href}
          fallbackLabel={reviewJob ? `${backHref.label} · ${reviewJob.title}` : backHref.label}
        />
      ) : null}

      <ProfileHero
        userId={id}
        name={name}
        headline={headline}
        subline={
          student?.graduation_year || alumni || asked.length || appliedAt ? (
            <div className="flex flex-wrap items-center gap-1.5 font-body text-xs text-muted-foreground">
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
              {asked.length ? (
                <Badge variant={matchedSkills.length ? "success" : "outline"}>
                  {matchedSet.size} of {asked.length} skills you asked for
                </Badge>
              ) : null}
              {appliedAt ? <Badge variant="outline">Applied {formatPkShortDate(appliedAt)}</Badge> : null}
            </div>
          ) : null
        }
        avatarUrl={profile.avatar_url}
        coverUrl={profile.cover_url}
        // The owner only sees this page as a preview; editing happens on /profile.
        editable={false}
        plain={!profile.cover_url}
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

      {facts.length ? (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
          {facts.map((fact) => (
            <div key={fact.label} className="min-w-0 rounded-2xl border border-sj-line bg-white px-4 py-3">
              <dt className="text-xs text-sj-muted">{fact.label}</dt>
              <dd className="mt-0.5 break-words text-[0.9375rem] font-semibold text-sj-ink">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div
        className={cn(
          "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]",
          reviewJob && "lg:grid-rows-[auto_1fr]"
        )}
      >
        {/* First on phones, top of the right column on desktop. */}
        {reviewJob && user ? (
          <div className="lg:col-start-2 lg:row-start-1">
            <CandidateDecision
              recruiterId={user.id}
              studentId={id}
              jobId={reviewJob.id}
              jobTitle={reviewJob.title}
              applied={Boolean(appliedAt)}
              decision={decision}
              stageLabel={stageLabel}
              chatHref={chatHref}
            />
          </div>
        ) : null}
        <div className={cn("min-w-0 space-y-6", reviewJob && "lg:col-start-1 lg:row-span-2 lg:row-start-1")}>
          {isCdcSuperAdmin ? (
            <Card className="shadow-none">
              <CardContent className="space-y-3 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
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
                    src={cvIsPdf ? pdfPreviewSrc(resumeHref) : resumeHref}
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
                <h2 className="mb-2 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">About</h2>
                <p className="font-body text-sm leading-relaxed text-muted-foreground">{profile.bio}</p>
              </CardContent>
            </Card>
          ) : null}

          {reviewJob && appliedAt ? (
            <div className="empty:hidden [&>div]:mt-0 [&>div]:border [&>div]:border-sj-line [&>div]:bg-white [&>div]:p-5">
              <ApplicationAnswersList jobId={reviewJob.id} studentId={id} screeningQuestions={reviewJob.screening_questions} />
            </div>
          ) : null}

          {student?.university || student?.degree || student?.graduation_year ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Education</h2>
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
                      <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Experience</h2>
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
                      <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Projects</h2>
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
                      <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Certifications</h2>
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
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {student.skills.map((s: string) => {
                    const wanted = matchedSet.has(s.trim())
                    return (
                      <Badge key={s} variant={wanted ? "success" : "secondary"} className={wanted ? "gap-1" : "font-normal"}>
                        {wanted ? <Check className="size-3" aria-hidden /> : null}
                        {s}
                      </Badge>
                    )
                  })}
                </div>
                {matchedSkills.length ? (
                  <p className="mt-3 text-[0.8125rem] text-sj-muted">Ticked skills are ones you asked for.</p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          {Array.isArray(student?.tools) && student.tools.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5 sm:p-6">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Tools</h2>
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

          {showRecruiterCv && resumeHref ? (
            <Card className="shadow-none">
              <CardContent className="space-y-3 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">CV</h2>
                  <Button asChild variant="outline" className="h-11 sm:h-9">
                    <a href={resumeHref} target="_blank" rel="noopener noreferrer">
                      <FileText className="h-4 w-4" />
                      Open CV
                    </a>
                  </Button>
                </div>
                {cvIsPdf ? (
                  <iframe
                    src={pdfPreviewSrc(resumeHref)}
                    title={`${name} CV`}
                    loading="lazy"
                    className="hidden h-[32rem] w-full rounded-xl border border-sj-line bg-white sm:block"
                  />
                ) : null}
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

        <aside className={cn("space-y-4 lg:sticky lg:top-24", reviewJob && "lg:col-start-2 lg:row-start-2")}>
          {isRecruiter && matchId ? <CandidateNotes key={matchId} matchId={matchId} initial={matchNotes} /> : null}

          {contactPhone || contactEmail ? (
            <Card className="shadow-none">
              <CardContent className="p-5">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Contact</h2>
                <ul className="m-0 list-none space-y-1 p-0">
                  {contactPhone ? (
                    <li>
                      <a
                        href={`tel:${contactPhone}`}
                        className="flex items-center gap-2.5 min-h-11 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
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
                        className="flex items-center gap-2.5 min-h-11 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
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

          {sharedWithEmployer.length ? (
            <Card className="shadow-none">
              <CardContent className="p-5">
                <h2 className="mb-3 font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">What you can see</h2>
                <ul className="m-0 list-none space-y-2 p-0 text-sm">
                  {sharedWithEmployer.map((item) => (
                    <li key={item.label} className={cn("flex items-start gap-2", item.on ? "text-sj-ink" : "text-sj-muted")}>
                      {item.on ? (
                        <Check className="mt-0.5 size-4 shrink-0 text-sj-green" aria-hidden />
                      ) : (
                        <Minus className="mt-0.5 size-4 shrink-0" aria-hidden />
                      )}
                      {item.label}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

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
                        className="flex items-center gap-2.5 min-h-11 rounded-xl px-2 py-2 font-body text-sm text-foreground transition-colors hover:bg-sj-lav-2"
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

/** What anyone who isn't allowed to see the profile gets instead. Names nothing about the student. */
function ProfileGate({ reason, next }: { reason: Exclude<ProfileAccess, { ok: true }>["reason"]; next: string }) {
  const signIn = `/login?next=${encodeURIComponent(next)}`
  return (
    <div className="mx-auto max-w-xl py-10">
      {reason === "unverified_employer" ? (
        <DashboardEmptyState
          icon={BadgeCheck}
          title="Available once your company is verified"
          description="To protect students, only verified employers can view student profiles. Finish your company profile and we'll review it."
          primaryAction={{ href: "/company", label: "Open company profile" }}
        />
      ) : (
        <DashboardEmptyState
          icon={Lock}
          title="Only verified employers can view this profile"
          description={
            reason === "signed_out"
              ? "Students share their profile with verified employers and their career office. Sign in with a verified employer account to view it."
              : "Students share their profile with verified employers and their career office only."
          }
          primaryAction={
            reason === "signed_out"
              ? { href: signIn, label: "Sign in" }
              : { href: "/dashboard", label: "Go to your dashboard" }
          }
          secondaryAction={reason === "signed_out" ? { href: "/signup?role=recruiter", label: "Create an employer account" } : undefined}
        />
      )}
    </div>
  )
}
