import Link from "next/link"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { redirect } from "next/navigation"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import { ProfileDetailsEditor, type ProfileDetails, type ProfileImportContext } from "@/components/profile/ProfileDetailsEditor"
import { parseAcademicHistory } from "@/lib/profile/academics"
import { mergeContact } from "@/lib/profile/contact"
import { parseCareerHistory } from "@/lib/profile/career"
import { studentCompleteness } from "@/lib/profile/completeness"
import { DiscoverableCard } from "@/components/profile/DiscoverableCard"
import { PublicProfileCard } from "@/components/profile/PublicProfileCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { AccountSettingsForm } from "@/components/account/AccountSettingsForm"
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"

/** A prefilled profile editor, separate from the first-run onboarding wizard. */
export default async function ProfileDetailsPage({
  searchParams,
}: {
  searchParams: Promise<{ linkedin?: string; linkedin_error?: string }>
}) {
  const query = await searchParams
  const [{ supabase, user }, appShellUser] = await Promise.all([getRequestUser(), loadAppShellUser()])
  if (!user) redirect("/login?next=/profile/details")

  const [{ data: profile }, studentRes, emailsOn] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, full_name, avatar_url, profile_video_url, bio")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("student_profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle(),
    loadEmailPreference(supabase, user.id),
  ])
  if ((profile?.role || appShellUser.role) !== "student") redirect("/profile")

  const row = studentRes.error ? null : studentRes.data
  const cgpa = row?.cgpa === null || row?.cgpa === undefined ? "" : Number(row.cgpa).toFixed(2)
  const contactRes = await supabase.from("student_profiles").select("phone, personal_email").eq("id", user.id).maybeSingle()
  const contact = mergeContact(
    contactRes.error ? null : (contactRes.data as { phone?: unknown; personal_email?: unknown } | null),
    user.user_metadata as Record<string, unknown> | null
  )
  const career = parseCareerHistory(row)
  const completeness = studentCompleteness({
    avatar: profile?.avatar_url,
    bio: profile?.bio,
    university: row?.university,
    skills: row?.skills,
    resume: row?.resume_url,
    hasResumeDocument: parseResumeLibrary((row as { resume_document?: unknown } | null | undefined)?.resume_document).length > 0,
    video: profile?.profile_video_url,
    linkedin: row?.linkedin_url,
    experience: career.work.length > 0,
    projects: career.projects.length > 0,
  })
  const firstIncomplete = completeness.items.find((item) => !item.done)

  const initial: ProfileDetails = {
    bio: profile?.bio || "",
    phone: contact.phone,
    personalEmail: contact.personalEmail,
    university: row?.university || "",
    degree: row?.degree || "",
    graduationYear: row?.graduation_year ? String(row.graduation_year) : "",
    cgpa,
    skills: row?.skills || [],
    tools: Array.isArray((row as { tools?: unknown } | null)?.tools) ? ((row as { tools: string[] }).tools) : [],
    categories: row?.preferred_job_categories || [],
    linkedin: row?.linkedin_url || "",
    github: row?.github_url || "",
    portfolio: row?.portfolio_url || "",
  }

  // Same fallback as /profile/education: a profile with only the single columns counts as one degree.
  let education = parseAcademicHistory((row as { academic_history?: unknown } | null)?.academic_history)
  if (!education.length && (row?.university || row?.degree)) {
    education = [
      {
        id: "primary",
        institution: row?.university || "",
        degree: row?.degree || "",
        department: (row as { department?: string | null } | null)?.department || "",
        startYear: "",
        endYear: row?.graduation_year ? String(row.graduation_year) : "",
        cgpa: row?.cgpa ? String(row.cgpa) : "",
        current: true,
      },
    ]
  }
  const linkedinIdentity = user.identities?.find((identity) => identity.provider === "linkedin_oidc")
  const linkedinData = (linkedinIdentity?.identity_data || {}) as Record<string, unknown>
  const importContext: ProfileImportContext = {
    fullName: profile?.full_name || "",
    education,
    work: career.work,
    linkedin: linkedinIdentity
      ? {
          name: String(linkedinData.name || linkedinData.full_name || ""),
          email: String(linkedinData.email || ""),
          picture: typeof linkedinData.picture === "string" ? linkedinData.picture : null,
        }
      : null,
    openLinkedinReview: query.linkedin === "connected",
    linkedinError: query.linkedin_error ? String(query.linkedin_error).slice(0, 200) : null,
  }

  const providers = Array.isArray(user.app_metadata?.providers)
    ? (user.app_metadata.providers as string[])
    : [user.app_metadata?.provider].filter((p): p is string => typeof p === "string")
  const schoolName = row?.university?.trim() || ""

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/profile" className="inline-flex min-h-11 items-center text-sm text-sj-muted hover:text-sj-ink">
          ← Me
        </Link>
        <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-sj-ink sm:text-[1.5rem]">Settings</h1>
        <p className="mt-1 text-sm text-sj-muted">Your account, privacy, notifications and profile details.</p>
      </div>
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {[
          ["Account", "#account"],
          ["Privacy", "#visibility"],
          ["Notifications", "#notifications"],
          ["About", "#about"],
          ["Contact", "#contact"],
          ["Education", "#education"],
          ["Skills", "#skills"],
          ["Links", "#links"],
          ["Photo and cover", "/profile#profile-photo"],
          ["More education", "/profile/education"],
          ["Experience", "/profile/experience"],
          ["CV builder", "/resume"],
          ["Intro video", "/profile#profile-video"],
        ].map(([label, href]) => (
          <Link
            key={label}
            href={href}
            className="inline-flex min-h-11 items-center rounded-full border border-sj-line bg-white px-3.5 text-[0.8125rem] font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink sm:min-h-9"
          >
            {label}
          </Link>
        ))}
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <section id="account" aria-label="Account" className="scroll-mt-24">
            <AccountSettingsForm
              userId={user.id}
              email={user.email ?? ""}
              initialName={profile?.full_name || String(user.user_metadata?.full_name || user.user_metadata?.name || "")}
            />
          </section>
          <DiscoverableCard
            userId={user.id}
            available={Boolean(row) && "discoverable" in (row as object)}
            initialOn={Boolean((row as { discoverable?: boolean | null } | null)?.discoverable)}
            initialNote={(row as { discoverable_note?: string | null } | null)?.discoverable_note || ""}
          />
          <PublicProfileCard
            userId={user.id}
            available={Boolean(row) && "public_profile" in (row as object)}
            initialOn={(row as { public_profile?: boolean | null } | null)?.public_profile === true}
          />
          <section id="notifications" aria-label="Notifications" className="scroll-mt-24">
            <EmailPreferencesCard userId={user.id} enabled={emailsOn} role="student" />
          </section>
          <section aria-labelledby="details-heading" className="space-y-4">
            <div>
              <h2 id="details-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
                Profile details
              </h2>
              <p className="mt-0.5 text-sm text-sj-muted">Press Save details when you are done.</p>
            </div>
            <ProfileDetailsEditor
              userId={user.id}
              initial={initial}
              completionPercent={completeness.percent}
              completionHref={firstIncomplete?.href || "#about"}
              nextIncompleteLabel={firstIncomplete?.label}
              hasResume={Boolean(row?.resume_url)}
              importContext={importContext}
            />
          </section>
          <DeleteAccountCard />
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="signin-heading">
            <h2 id="signin-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
              Sign-in
            </h2>
            {providers.includes("google") ? (
              <p className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold text-sj-ink">
                Google
                <span className="rounded-full bg-sj-green-bg px-2.5 py-0.5 text-xs font-semibold text-sj-green">Connected</span>
              </p>
            ) : null}
            {linkedinIdentity ? (
              <p className="mt-3 flex items-center justify-between gap-3 text-sm font-semibold text-sj-ink">
                LinkedIn
                <span className="rounded-full bg-sj-green-bg px-2.5 py-0.5 text-xs font-semibold text-sj-green">Connected</span>
              </p>
            ) : null}
            <p className="mt-2 break-words text-sm text-sj-muted">{user.email}</p>
            <Link href="#account-password" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline">
              Change password
            </Link>
          </section>
          <section className="rounded-2xl border border-sj-line bg-white p-5" aria-labelledby="school-heading">
            <h2 id="school-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
              Career center
            </h2>
            <p className="mt-3 break-words text-sm font-semibold text-sj-ink">{schoolName || "No university added yet"}</p>
            <p className="mt-1 text-sm text-sj-muted">
              {schoolName
                ? "Your career center can see your profile and applications."
                : "Add your university to connect with its career center."}
            </p>
            <Link
              href={schoolName ? "/career-office" : "#education"}
              className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep hover:underline"
            >
              {schoolName ? "Open your career center →" : "Add your university →"}
            </Link>
          </section>
        </aside>
      </div>
    </div>
  )
}
