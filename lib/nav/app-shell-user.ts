import { cache } from "react"
import { isSignedOutError } from "@/lib/supabase/auth-errors"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"
import type { UserRole } from "@/types"
import {
  isRecruiterOnboardingComplete,
  isStudentOnboardingComplete,
  RECRUITER_ONBOARDING_SELECT,
  STUDENT_ONBOARDING_SELECT,
  studentCompleteness,
  type StudentOnboardingFields,
} from "@/lib/profile/completeness"
import { normalizeModules, type AdminStaffRole } from "@/lib/admin/modules"
import { canonicalizeUniversity } from "@/lib/campus/student-campus"
import { parseResumeLibrary } from "@/lib/resume/schema"
import { IOBM_UNIVERSITY_NAME } from "@/lib/sso/iobm"

export type AppShellUser = {
  userId: string | null
  email: string | null
  role: UserRole | "admin"
  fullName: string | null
  avatarUrl: string | null
  shareTitle: string | null
  /** RBAC modules when role is admin */
  adminModules?: string[]
  isAlumni?: boolean
  university?: string | null
  staffRole?: string | null
  /** Per-staff permission switches; null/undefined means the role default applies. */
  accessGrants?: string[] | null
  /** Students: profile strength for the sidebar card (same number as the profile page). */
  profileStrength?: { percent: number; next: { label: string; href: string } | null } | null
}

/** One auth + profile round-trip per request (shared across layout/pages). */
export const getRequestUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  // A session that died overnight means "signed out": pages send the user to log in. Throwing here
  // crashed the whole page, and reloading crashed it again (DEV-10). Outages still throw.
  if (error && !isSignedOutError(error)) throw error
  return { supabase, user: error ? null : user }
})

/** Primitive arg so layout + page share one React cache entry per request. */
export const loadAppShellUser = cache(async (requireOnboarding = false): Promise<AppShellUser> => {
  const { supabase, user } = await getRequestUser()

  const empty: AppShellUser = {
    userId: null,
    email: null,
    role: "student",
    fullName: null,
    avatarUrl: null,
    shareTitle: null,
    adminModules: undefined,
    isAlumni: false,
    university: null,
    staffRole: null,
  }
  if (!user) return empty

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, avatar_url, bio")
    .eq("id", user.id)
    .maybeSingle()

  const role = (profile?.role as UserRole | "admin") || "student"
  let shareTitle = profile?.full_name ?? null
  let adminModules: string[] | undefined
  let isAlumni = false
  let university: string | null = null
  let staffRole: string | null = null
  let accessGrants: string[] | null = null
  let profileStrength: AppShellUser["profileStrength"] = null

  if (role === "recruiter") {
    const { data: company } = await supabase
      .from("recruiter_profiles")
      .select(RECRUITER_ONBOARDING_SELECT)
      .eq("id", user.id)
      .maybeSingle()
    if (company?.company_name) shareTitle = company.company_name
    if (requireOnboarding && !isRecruiterOnboardingComplete(company)) redirect("/onboarding")
  } else if (role === "student") {
    const first = await supabase
      .from("student_profiles")
      .select(`${STUDENT_ONBOARDING_SELECT}, is_alumni, work_history, resume_document`)
      .eq("id", user.id)
      .maybeSingle()
    let student = first.data as
      | (StudentOnboardingFields & { is_alumni?: boolean | null; work_history?: unknown; resume_document?: unknown })
      | null
    if (first.error) {
      const retry = await supabase
        .from("student_profiles")
        .select(STUDENT_ONBOARDING_SELECT)
        .eq("id", user.id)
        .maybeSingle()
      student = retry.data as typeof student
    }
    // Only first-time students are sent to setup. Anyone who finished it (or chose "Save and leave")
    // is never bounced back, even if they later clear a field.
    const setupDone = Boolean(user.user_metadata?.onboarding_completed_at || user.user_metadata?.onboarding_deferred_at)
    if (requireOnboarding && !setupDone && !isStudentOnboardingComplete(student)) redirect("/onboarding")
    // Metadata fallback: the SSO alumni portal writes user_metadata.alumni, and the column may be missing (QA FEAT-8).
    const strength = studentCompleteness({
      avatar: profile?.avatar_url,
      bio: (profile as { bio?: string | null } | null)?.bio,
      university: student?.university,
      skills: student?.skills,
      resume: student?.resume_url,
      hasResumeDocument: parseResumeLibrary(student?.resume_document).length > 0,
      linkedin: student?.linkedin_url,
      experience: Array.isArray(student?.work_history) && student.work_history.length > 0,
    })
    const next = strength.items.find((item) => !item.done && !item.label.includes("optional"))
    profileStrength = { percent: strength.percent, next: next ? { label: next.label, href: next.href } : null }
    isAlumni = student?.is_alumni === true || user.user_metadata?.alumni === true || user.user_metadata?.portal === "alumni"
    const metaUni = typeof user.user_metadata?.university === "string" ? user.user_metadata.university : ""
    university =
      canonicalizeUniversity(student?.university || metaUni) ||
      (user.user_metadata?.sso === "iobm" ? IOBM_UNIVERSITY_NAME : null)
  } else if (role === "admin") {
    const { data: staff, error: staffError } = await supabase
      .from("platform_staff")
      .select("staff_role, modules")
      .eq("user_id", user.id)
      .maybeSingle()
    const staffRole: AdminStaffRole = staffError
      ? "super_admin"
      : (staff?.staff_role as AdminStaffRole) || "moderator"
    adminModules = normalizeModules(staffError ? ["all"] : (staff?.modules as string[] | null), staffRole)
  } else if (role === "university") {
    const first = await supabase
      .from("campus_staff")
      .select("staff_role, university, access_grants")
      .eq("user_id", user.id)
      .maybeSingle()
    let campusStaff = first.data as { staff_role?: string | null; university?: string | null; access_grants?: string[] | null } | null
    if (first.error) {
      const retry = await supabase
        .from("campus_staff")
        .select("staff_role, university")
        .eq("user_id", user.id)
        .maybeSingle()
      campusStaff = retry.data
    }
    staffRole = campusStaff?.staff_role || null
    university = campusStaff?.university || university
    accessGrants = campusStaff?.access_grants ?? null
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    role,
    fullName: profile?.full_name ?? null,
    avatarUrl: profile?.avatar_url ?? null,
    shareTitle,
    adminModules,
    isAlumni,
    university,
    staffRole,
    accessGrants,
    profileStrength,
  }
})
