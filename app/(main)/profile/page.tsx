/* eslint-disable @typescript-eslint/no-explicit-any */
import React from "react"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { redirect } from "next/navigation"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import {
  Edit,
  CheckCircle,
  Clock,
  Globe,
  Users,
} from "lucide-react"
import Link from "next/link"
import { ProfileVideoBlock } from "@/components/profile/ProfileVideoBlock"
import { ShareButton } from "@/components/share/ShareButton"
import { CompletenessCard } from "@/components/profile/CompletenessCard"
import { ProfileHero } from "@/components/profile/ProfileHero"
import { recruiterCompleteness, studentCompleteness } from "@/lib/profile/completeness"
import { currentRole, parseCareerHistory } from "@/lib/profile/career"
import { mergeContact } from "@/lib/profile/contact"
import { studentIsAlumni } from "@/lib/jobs/targeting"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ProfilePosts } from "@/components/feed/ProfilePosts"
import { profileSharePath } from "@/lib/share/profile-path"
import { publicStorageUrl, signedStorageUrl } from "@/lib/storage/signed-url"
import { RecruiterIntegrationsCard } from "@/components/hiring/RecruiterIntegrationsCard"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { getInitials } from "@/lib/utils"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"
import { StudentProfileView } from "@/components/profile/StudentProfileView"
import type { UserRole } from "@/types"

type TeamMember = { user_id: string; role: string; full_name: string | null }

/** The recruiter's teammates. Null when they have no company team yet, or it could not be read. */
async function loadTeam(
  supabase: Awaited<ReturnType<typeof getRequestUser>>["supabase"],
  userId: string
): Promise<TeamMember[] | null> {
  const { data: membership } = await supabase.from("company_members").select("company_id").eq("user_id", userId).maybeSingle()
  if (!membership?.company_id) return null
  const { data } = await supabase
    .from("company_members")
    .select("user_id, role, profiles(full_name)")
    .eq("company_id", membership.company_id)
    .order("created_at", { ascending: true })
    .limit(50)
  return ((data || []) as any[]).map((row) => {
    const person = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles
    return { user_id: row.user_id, role: row.role, full_name: person?.full_name || null }
  })
}

export default async function ProfilePage() {
  const [{ supabase, user }, appShellUser] = await Promise.all([getRequestUser(), loadAppShellUser()])
  if (!user) redirect("/login")

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, full_name, avatar_url, cover_url, bio, profile_video_url, created_at")
    .eq("id", user.id)
    .maybeSingle()
  const role = profile?.role || appShellUser.role
  const isStudent = role === "student"
  const isRecruiter = role === "recruiter"

  const [
    emailsOn,
    studentRes,
    recruiterRes,
    matchCountRes,
    activityCountRes,
    recruiterJobs,
    postsCountRes,
  ] = await Promise.all([
    loadEmailPreference(supabase, user.id),
    isStudent
      ? supabase
          .from("student_profiles")
          .select(
            "*",
          )
          .eq("id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null as any }),
    isRecruiter
      ? supabase
          .from("recruiter_profiles")
          .select(
            // company_size isn't a column on this table; the page reads employee_count and calendly_url.
            "*",
          )
          .eq("id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null as any }),
    supabase
      .from("matches")
      .select("id", { count: "exact", head: true })
      .or(`student_id.eq.${user.id},recruiter_id.eq.${user.id}`),
    isStudent
      ? supabase
          .from("job_swipes")
          .select("id", { count: "exact", head: true })
          .eq("student_id", user.id)
          .eq("direction", "right")
      : supabase.from("jobs").select("id", { count: "exact", head: true }).eq("recruiter_id", user.id),
    isRecruiter
      ? supabase
          .from("jobs")
          .select("id, title, is_active")
          .eq("recruiter_id", user.id)
          .order("created_at", { ascending: false })
          .limit(12)
      : Promise.resolve({ data: [] as any[] }),
    supabase.from("feed_posts").select("id", { count: "exact", head: true }).eq("author_id", user.id),
  ])

  const studentProfile = studentRes.data
  const recruiterProfile = recruiterRes.data
  const matchCount = matchCountRes.count
  const activityCount = activityCountRes.count
  const postCount = postsCountRes.error ? 0 : postsCountRes.count ?? 0

  const rp = recruiterProfile as any
  const sp = studentProfile as any
  const avatarBucket = isRecruiter && rp?.logo_url ? "logos" : "avatars"
  const avatarSource = isRecruiter ? rp?.logo_url || profile?.avatar_url : profile?.avatar_url
  const avatarDisplayUrl = publicStorageUrl(supabase, avatarBucket, avatarSource)
  const coverDisplayUrl = publicStorageUrl(supabase, "avatars", profile?.cover_url)
  const resumeHref = sp?.resume_url
    ? await signedStorageUrl(supabase, "resumes", sp.resume_url)
    : null
  const career = parseCareerHistory(sp)
  const alumni = isStudent && studentIsAlumni(sp)
  const contactRes = isStudent
    ? await supabase.from("student_profiles").select("phone, personal_email").eq("id", user.id).maybeSingle()
    : null
  const contact = mergeContact(
    contactRes && !contactRes.error ? (contactRes.data as { phone?: unknown; personal_email?: unknown } | null) : null,
    user.user_metadata as Record<string, unknown> | null
  )
  const nowRole = currentRole(career.work)
  const cvBuilt = isStudent && parseResumeLibrary((sp as { resume_document?: unknown } | null | undefined)?.resume_document).length > 0
  const completeness = isStudent
    ? studentCompleteness({
        avatar: profile?.avatar_url,
        bio: profile?.bio,
        university: sp?.university,
        skills: sp?.skills,
        resume: sp?.resume_url,
        hasResumeDocument: cvBuilt,
        video: profile?.profile_video_url,
        linkedin: sp?.linkedin_url,
        experience: career.work.length > 0,
        projects: career.projects.length > 0,
      })
    : isRecruiter
      ? recruiterCompleteness({
          logo: rp?.logo_url,
          description: rp?.description,
          website: rp?.website_url,
          industry: rp?.industry,
          video: profile?.profile_video_url,
        })
      : null

  const headline = isRecruiter
    ? [rp?.company_name, rp?.industry].filter(Boolean).join(" · ") || "Recruiter"
    : alumni && nowRole
      ? [nowRole.position, nowRole.name].filter(Boolean).join(" at ")
      : [sp?.degree, sp?.university].filter(Boolean).join(" · ") || (alumni ? "Alumni" : "Student")
  const displayName = isRecruiter ? rp?.company_name || profile?.full_name || "Company" : profile?.full_name || "You"

  if (isStudent && completeness) {
    return (
      <StudentProfileView
        userId={user.id}
        email={user.email}
        name={displayName}
        headline={headline}
        bio={profile?.bio}
        avatarUrl={avatarDisplayUrl}
        rawAvatarUrl={profile?.avatar_url ?? null}
        coverUrl={coverDisplayUrl}
        videoUrl={profile?.profile_video_url ?? null}
        student={sp}
        career={career}
        alumni={alumni}
        contact={contact}
        cvHref={resumeHref}
        cvBuilt={cvBuilt}
        completeness={completeness}
        counts={{ applied: activityCount ?? 0, matches: matchCount ?? 0, posts: postCount }}
        emailsOn={emailsOn}
      />
    )
  }

  const team = isRecruiter ? await loadTeam(supabase, user.id) : null

  return (
    <div className={isRecruiter ? "mx-auto max-w-5xl space-y-6" : "mx-auto max-w-3xl space-y-8"}>
      {isRecruiter ? (
        <DashboardPageHeader title="Settings" description={`Company, team, calendar and emails for ${displayName}.`} />
      ) : null}
      <ProfileHero
        userId={user.id}
        name={displayName}
        headline={headline}
        subline={<p className="font-body text-xs text-muted-foreground">{user.email}</p>}
        avatarUrl={avatarDisplayUrl}
        coverUrl={coverDisplayUrl}
        editable
        photoKind={isRecruiter ? "logo" : "avatar"}
        actions={
          <>
            {isRecruiter ? (
              <ShareButton path={`/company/${user.id}`} title={rp?.company_name || "Company"} label="Share profile" />
            ) : null}
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link href={isRecruiter ? "/company" : "/onboarding"}>
                <Edit className="h-4 w-4" />
                Edit
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[240px_1fr]">
        {/* Sticky so the short left column doesn't leave a blank strip as the right side scrolls. */}
        <div className="space-y-4 md:sticky md:top-6">
          <Card className="">
            <CardContent className="p-4">
              {isRecruiter ? (
                rp?.is_approved ? (
                  <Badge variant="secondary" className="mb-3 text-[10px]">
                    <CheckCircle className="mr-1 h-3 w-3" />
                    Approved
                  </Badge>
                ) : (
                  <Badge variant="outline" className="mb-3 text-[10px]">
                    <Clock className="mr-1 h-3 w-3" />
                    Pending
                  </Badge>
                )
              ) : null}
              <div className="grid w-full grid-cols-3 gap-2">
                <div>
                  <p className="font-heading text-sm font-semibold tabular-nums">{activityCount ?? 0}</p>
                  <p className="font-body text-[11px] text-muted-foreground">Jobs</p>
                </div>
                <div>
                  <p className="font-heading text-sm font-semibold tabular-nums">{matchCount ?? 0}</p>
                  <p className="font-body text-[11px] text-muted-foreground">Matches</p>
                </div>
                <div>
                  <p className="font-heading text-sm font-semibold tabular-nums">{postCount}</p>
                  <p className="font-body text-[11px] text-muted-foreground">Posts</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {completeness ? <CompletenessCard percent={completeness.percent} items={completeness.items} /> : null}
        </div>

        <div className="space-y-4">
          {isRecruiter ? (
            <Card className="">
              <CardContent className="space-y-4 p-5">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Company</h2>
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Name</dt>
                    <dd className="font-body text-sm">{rp?.company_name || "Not set"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Industry</dt>
                    <dd className="font-body text-sm">{rp?.industry || "Not added yet"}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Employees</dt>
                    <dd className="flex items-center gap-1 font-body text-sm">
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                      {rp?.employee_count || "Not added yet"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Website</dt>
                    <dd className="font-body text-sm">
                      {rp?.website_url ? (
                        <a href={rp.website_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                          <Globe className="h-3.5 w-3.5" />
                          Site
                        </a>
                      ) : (
                        "Not added yet"
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="font-body text-sm leading-relaxed">{rp?.description || "No description yet."}</p>
              </CardContent>
            </Card>
          ) : null}

          {isRecruiter ? (
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Team</h2>
                  <Button asChild variant="outline" className="h-11 sm:h-9">
                    <Link href="/company">Manage team</Link>
                  </Button>
                </div>
                {team?.length ? (
                  <ul className="divide-y divide-sj-line">
                    {team.map((member) => (
                      <li key={member.user_id} className="flex items-center gap-3 py-2.5 text-sm last:pb-0">
                        <span
                          aria-hidden
                          className="grid size-9 shrink-0 place-items-center rounded-full bg-sj-lav text-xs font-bold text-sj-violet-deep"
                        >
                          {getInitials(member.full_name || "Recruiter")}
                        </span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-sj-ink">
                          {member.full_name || "Recruiter"}
                          {member.user_id === user.id ? <span className="font-normal text-sj-muted"> (you)</span> : null}
                        </span>
                        <Badge variant="outline">{member.role === "owner" ? "Owner" : "Recruiter"}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-sj-muted">Add teammates from your company page. Each one gets their own jobs and applicants.</p>
                )}
              </CardContent>
            </Card>
          ) : null}

          {isRecruiter ? <EmailPreferencesCard userId={user.id} enabled={emailsOn} role="recruiter" /> : null}

          {isRecruiter ? <RecruiterIntegrationsCard calendlyUrl={rp?.calendly_url} /> : null}

          {isRecruiter ? (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Security</h2>
                  <p className="mt-1 text-[0.8125rem] text-sj-muted">Change your name or password, or delete your account.</p>
                </div>
                <Button asChild variant="outline" className="h-11 sm:h-9">
                  <Link href="/account">Open account</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {/* Employers describe themselves in the Company card above; a personal bio here was a
              second, always-empty "About" for them. */}
          {!isRecruiter ? (
          <Card id="about" className="">
            <CardContent className="p-5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">About</h2>
              </div>
              <p className="font-body text-sm leading-relaxed">{profile?.bio || "No bio yet. Add a short summary so people know what you do."}</p>
            </CardContent>
          </Card>
          ) : null}

          <div id="profile-video">
            <ProfileVideoBlock userId={user.id} initialVideoUrl={(profile as any)?.profile_video_url ?? null} />
          </div>

          <ProfilePosts
            profileUserId={user.id}
            headline={headline}
            currentUser={{
              id: user.id,
              fullName: profile?.full_name || "You",
              avatarUrl: profile?.avatar_url ?? null,
              role: (profile?.role as UserRole) || "student",
              headline,
              bio: profile?.bio ?? null,
              profilePath: profileSharePath(profile?.role, user.id),
            }}
          />

          {isRecruiter ? (
            <Card className="">
              <CardContent className="space-y-3 p-5">
                <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Share a job</h2>
                {(recruiterJobs.data || []).length === 0 ? (
                  <Link href="/jobs/new" className="font-body text-sm text-primary hover:underline">
                    Post your first role
                  </Link>
                ) : (
                  (recruiterJobs.data || []).map((job: any) => (
                    <div key={job.id} className="flex items-center justify-between gap-2">
                      <Link href={`/jobs/${job.id}`} className="truncate font-body text-sm hover:underline">
                        {job.title}
                      </Link>
                      <ShareButton path={`/jobs/${job.id}`} title={job.title} size="sm" label="Share" />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}

        </div>
      </div>
    </div>
  )
}
