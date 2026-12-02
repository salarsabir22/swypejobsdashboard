import { safeInternalPath } from "@/lib/utils"

export type CompletenessItem = { id: string; label: string; done: boolean; href: string }

export type AppRole = "student" | "recruiter" | "university" | "admin"

/** Resolve the account role for redirects. Profile wins; heal from staff/recruiter rows. */
export async function resolveAppRole(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  userId: string,
  opts?: { profileRole?: string | null; metaRole?: string | null }
): Promise<AppRole | null> {
  let role = opts?.profileRole
  if (role !== "student" && role !== "recruiter" && role !== "university" && role !== "admin") {
    const meta = opts?.metaRole
    role = meta === "student" || meta === "recruiter" || meta === "university" || meta === "admin" ? meta : undefined
  }
  if (role !== "university" && role !== "admin") {
    const { data: staff } = await supabase.from("campus_staff").select("user_id").eq("user_id", userId).maybeSingle()
    if (staff) role = "university"
  }
  if (role !== "recruiter" && role !== "university" && role !== "admin") {
    const { data: recruiterRow } = await supabase.from("recruiter_profiles").select("id").eq("id", userId).maybeSingle()
    if (recruiterRow) role = "recruiter"
  }
  if (role === "student" || role === "recruiter" || role === "university" || role === "admin") return role
  return null
}

export function clearSignupIntent() {
  if (typeof window === "undefined") return
  localStorage.removeItem("pending_role")
  localStorage.removeItem("pending_university")
  localStorage.removeItem("pending_staff_role")
  localStorage.removeItem("pending_alumni")
  localStorage.removeItem("pending_sso")
  localStorage.removeItem("pending_portal")
  localStorage.removeItem("pending_iobm_claim")
}

export type SignupIntentRole = "student" | "recruiter" | "university"

/** Explicit signup choice from URL, localStorage, or auth metadata. */
export function signupIntentRole(opts: {
  roleParam?: string | null
  pendingRole?: string | null
  metaRole?: string | null
}): SignupIntentRole | null {
  for (const value of [opts.roleParam, opts.pendingRole, opts.metaRole]) {
    if (value === "student" || value === "recruiter" || value === "university") return value
  }
  return null
}

async function studentHasProgress(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  userId: string
) {
  const { data } = await supabase
    .from("student_profiles")
    .select("degree, graduation_year, skills")
    .eq("id", userId)
    .maybeSingle()
  const skills = (data?.skills as string[] | null) || []
  return Boolean(data?.degree || data?.graduation_year || skills.length > 0)
}

/**
 * Write the chosen signup role onto profiles.
 * DB triggers often default new rows to "student" — overwrite that when signup intent is recruiter/university
 * and the student profile is still empty.
 */
export async function applySignupRole(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any },
  userId: string,
  intent: SignupIntentRole,
  opts?: { fullName?: string | null; existingRole?: string | null }
): Promise<SignupIntentRole> {
  const existing = opts?.existingRole
  if (existing === "admin") return intent
  if (existing === "recruiter" && intent === "student") return "recruiter"
  if (existing === "university" && intent !== "university") return "university"

  if (existing === "student" && intent !== "student") {
    if (await studentHasProgress(supabase, userId)) return "student"
  }

  const row: Record<string, unknown> = { id: userId, role: intent }
  if (opts?.fullName?.trim()) row.full_name = opts.fullName.trim()

  const upserted = await supabase.from("profiles").upsert(row, { onConflict: "id" })
  if (upserted.error) {
    await supabase.from("profiles").update({ role: intent, ...(opts?.fullName?.trim() ? { full_name: opts.fullName.trim() } : {}) }).eq("id", userId)
  }

  if (intent === "recruiter") {
    await supabase.from("recruiter_profiles").upsert(
      { id: userId, company_name: "My company", description: "", hiring_focus: "" },
      { onConflict: "id" }
    )
  }

  return intent
}

export const STUDENT_ONBOARDING_SELECT =
  "university, degree, graduation_year, skills, preferred_job_categories, linkedin_url, github_url, portfolio_url, resume_url"

export type StudentOnboardingFields = {
  university?: string | null
  degree?: string | null
  graduation_year?: number | string | null
  skills?: string[] | null
  preferred_job_categories?: string[] | null
  linkedin_url?: string | null
  github_url?: string | null
  portfolio_url?: string | null
  resume_url?: string | null
}

export function isStudentOnboardingComplete(row: StudentOnboardingFields | null | undefined) {
  if (!row) return false
  const skills = row.skills ?? []
  const categories = row.preferred_job_categories ?? []
  const hasLink = Boolean(
    row.linkedin_url?.trim() ||
      row.github_url?.trim() ||
      row.portfolio_url?.trim() ||
      row.resume_url?.trim()
  )
  return (
    Boolean(row.university?.trim()) &&
    Boolean(row.degree?.trim()) &&
    Boolean(row.graduation_year) &&
    skills.length >= 3 &&
    categories.length >= 1 &&
    hasLink
  )
}

export const RECRUITER_ONBOARDING_SELECT = "company_name, description, hiring_focus"

export type RecruiterOnboardingFields = {
  company_name?: string | null
  description?: string | null
  hiring_focus?: string | null
}

export function isRecruiterOnboardingComplete(row: RecruiterOnboardingFields | null | undefined) {
  if (!row) return false
  return (
    Boolean(row.company_name?.trim()) &&
    (row.description?.trim().length ?? 0) >= 30 &&
    (row.hiring_focus?.trim().length ?? 0) >= 10
  )
}

function isDashboardPath(path: string) {
  return path === "/dashboard" || path.startsWith("/dashboard/")
}

function isMarketingPath(path: string) {
  const p = path.split("?")[0]
  return (
    p === "/" ||
    p === "/waitlist" ||
    p === "/universities" ||
    p === "/corporates" ||
    p === "/privacy" ||
    p === "/terms" ||
    p === "/login" ||
    p === "/signup" ||
    p === "/university" ||
    p.startsWith("/university/")
  )
}

function appNext(path: string | null) {
  if (!path || isMarketingPath(path) || isDashboardPath(path)) return null
  return path
}

/** Where to send a user after login. Never bounce back to the waitlist landing. */
export function postAuthRedirect(opts: {
  role?: string | null
  studentReady?: boolean
  recruiterReady?: boolean
  next?: string | null
}) {
  const role = opts.role
  const next = appNext(safeInternalPath(opts.next))

  if (role === "admin") return next || "/admin/users"
  if (role === "university") return next || "/campus"
  if (role === "recruiter") {
    if (!opts.recruiterReady) return next || "/onboarding"
    return next || "/jobs"
  }
  if (role === "student") {
    if (!opts.studentReady) return next || "/onboarding"
    if (next && next !== "/onboarding") return next
    return "/dashboard"
  }
  return "/onboarding"
}

export function studentCompleteness(opts: {
  avatar?: string | null
  bio?: string | null
  university?: string | null
  skills?: string[] | null
  resume?: string | null
  video?: string | null
  linkedin?: string | null
  experience?: boolean
  projects?: boolean
}): { percent: number; items: CompletenessItem[] } {
  const items: CompletenessItem[] = [
    { id: "photo", label: "Profile photo", done: Boolean(opts.avatar), href: "/profile#profile-photo" },
    { id: "bio", label: "Bio", done: Boolean(opts.bio?.trim()), href: "/profile/details#about" },
    { id: "school", label: "Education", done: Boolean(opts.university), href: "/profile/education" },
    { id: "skills", label: "At least 3 skills", done: (opts.skills?.length ?? 0) >= 3, href: "/profile/details#skills" },
    { id: "resume", label: "Resume", done: Boolean(opts.resume), href: "/resume" },
    { id: "video", label: "Intro video", done: Boolean(opts.video), href: "/profile#profile-video" },
    { id: "linkedin", label: "LinkedIn", done: Boolean(opts.linkedin), href: "/profile/details#links" },
    { id: "experience", label: "Work experience", done: Boolean(opts.experience), href: "/profile/experience" },
    { id: "projects", label: "A project", done: Boolean(opts.projects), href: "/profile/experience" },
  ]
  const done = items.filter((i) => i.done).length
  return { percent: Math.round((done / items.length) * 100), items }
}

export function recruiterCompleteness(opts: {
  logo?: string | null
  description?: string | null
  website?: string | null
  industry?: string | null
  video?: string | null
}): { percent: number; items: CompletenessItem[] } {
  const items: CompletenessItem[] = [
    { id: "logo", label: "Company logo", done: Boolean(opts.logo), href: "/onboarding" },
    { id: "about", label: "Company description", done: Boolean(opts.description?.trim()), href: "/onboarding" },
    { id: "industry", label: "Industry", done: Boolean(opts.industry), href: "/onboarding" },
    { id: "web", label: "Website", done: Boolean(opts.website), href: "/onboarding" },
    { id: "video", label: "Intro video", done: Boolean(opts.video), href: "/onboarding" },
  ]
  const done = items.filter((i) => i.done).length
  return { percent: Math.round((done / items.length) * 100), items }
}
