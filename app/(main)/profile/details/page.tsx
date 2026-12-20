import Link from "next/link"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import { ProfileDetailsEditor, type ProfileDetails } from "@/components/profile/ProfileDetailsEditor"
import { mergeContact } from "@/lib/profile/contact"
import { parseCareerHistory } from "@/lib/profile/career"
import { studentCompleteness } from "@/lib/profile/completeness"
import { ProfileHero } from "@/components/profile/ProfileHero"
import { DiscoverableCard } from "@/components/profile/DiscoverableCard"
import { EmailPreferencesCard } from "@/components/profile/EmailPreferencesCard"
import { AccountSettingsForm } from "@/components/account/AccountSettingsForm"
import { DeleteAccountCard } from "@/components/account/DeleteAccountCard"
import { loadEmailPreference } from "@/lib/profile/email-preference"
import { publicStorageUrl } from "@/lib/storage/signed-url"
import { Button } from "@/components/ui/button"

/** A prefilled profile editor, separate from the first-run onboarding wizard. */
export default async function ProfileDetailsPage() {
  const [{ supabase, user }, appShellUser] = await Promise.all([getRequestUser(), loadAppShellUser()])
  if (!user) redirect("/login?next=/profile/details")

  const [{ data: profile }, studentRes, emailsOn] = await Promise.all([
    supabase
      .from("profiles")
      .select("role, full_name, avatar_url, cover_url, profile_video_url, bio")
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
  // Same public URLs as the profile page. Falling back to the raw storage path when signing
  // failed produced a broken image, so Edit details showed initials and the default cover.
  const avatarUrl = publicStorageUrl(supabase, "avatars", profile?.avatar_url)
  const coverUrl = publicStorageUrl(supabase, "avatars", profile?.cover_url)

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

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <ProfileHero
        userId={user.id}
        name={profile?.full_name || String(user.user_metadata?.full_name || user.user_metadata?.name || "Your profile")}
        headline={[row?.degree, row?.university].filter(Boolean).join(" · ") || "Student"}
        subline={<p className="font-body text-xs text-muted-foreground">{user.email}</p>}
        avatarUrl={avatarUrl}
        coverUrl={coverUrl}
        editable
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" size="icon" className="h-10 w-10 shrink-0 rounded-full" asChild>
          <Link href="/profile" aria-label="Back to profile">
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-foreground sm:text-[1.5rem]">Settings</h1>
          <p className="text-sm text-sj-muted">
            Your account, contact details and profile. Press Save when you are done.
          </p>
        </div>
      </div>
      <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
        {[
          ["About", "#about"],
          ["Contact", "#contact"],
          ["Education", "#education"],
          ["Skills", "#skills"],
          ["Links", "#links"],
          ["Visibility", "#visibility"],
          ["Account & emails", "#account"],
          ["More education", "/profile/education"],
          ["Experience", "/profile/experience"],
          ["Resume", "/resume"],
          ["Intro video", "/profile#profile-video"],
        ].map(([label, href]) => (
          <Link key={label} href={href} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-sj-lav-2">
            {label}
          </Link>
        ))}
      </nav>
      <ProfileDetailsEditor
        userId={user.id}
        initial={initial}
        completionPercent={completeness.percent}
        completionHref={firstIncomplete?.href || "#about"}
        nextIncompleteLabel={firstIncomplete?.label}
        hasResume={Boolean(row?.resume_url)}
      />
      <DiscoverableCard
        userId={user.id}
        available={Boolean(row) && "discoverable" in (row as object)}
        initialOn={Boolean((row as { discoverable?: boolean | null } | null)?.discoverable)}
        initialNote={(row as { discoverable_note?: string | null } | null)?.discoverable_note || ""}
      />
      <section id="account" aria-labelledby="account-heading" className="scroll-mt-24 space-y-4">
        <h2 id="account-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
          Account and emails
        </h2>
        <EmailPreferencesCard userId={user.id} enabled={emailsOn} role="student" />
        <AccountSettingsForm
          userId={user.id}
          email={user.email ?? ""}
          initialName={profile?.full_name || String(user.user_metadata?.full_name || user.user_metadata?.name || "")}
        />
        <DeleteAccountCard />
      </section>
    </div>
  )
}
