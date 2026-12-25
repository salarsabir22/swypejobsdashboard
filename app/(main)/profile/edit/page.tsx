import Link from "next/link"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { redirect } from "next/navigation"
import { getRequestUser, loadAppShellUser } from "@/lib/nav/app-shell-user"
import { ProfileDetailsEditor, type ProfileDetails, type ProfileImportContext } from "@/components/profile/ProfileDetailsEditor"
import { parseAcademicHistory } from "@/lib/profile/academics"
import { mergeContact } from "@/lib/profile/contact"
import { parseCareerHistory } from "@/lib/profile/career"
import { studentCompleteness } from "@/lib/profile/completeness"

/** A prefilled profile editor, separate from the first-run onboarding wizard. */
export default async function EditProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ linkedin?: string; linkedin_error?: string }>
}) {
  const query = await searchParams
  const [{ supabase, user }, appShellUser] = await Promise.all([getRequestUser(), loadAppShellUser()])
  if (!user) redirect("/login?next=/profile/edit")

  const [{ data: profile }, studentRes] = await Promise.all([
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/profile" className="inline-flex min-h-11 items-center text-sm text-sj-muted hover:text-sj-ink">
          ← Me
        </Link>
        <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-sj-ink sm:text-[1.5rem]">Edit profile</h1>
        <p className="mt-1 text-sm text-sj-muted">Fill this in from your CV or LinkedIn, or type it yourself. Press Save details when you are done.</p>
      </div>
      <nav aria-label="Profile sections" className="flex flex-wrap gap-2">
        {[
          ["Import", "#import"],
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

      <ProfileDetailsEditor
        userId={user.id}
        initial={initial}
        completionPercent={completeness.percent}
        completionHref={firstIncomplete?.href || "#about"}
        nextIncompleteLabel={firstIncomplete?.label}
        hasResume={Boolean(row?.resume_url)}
        importContext={importContext}
      />
    </div>
  )
}
