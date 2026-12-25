/**
 * Mandatory student profile fields: a CV, and gender for students of a university.
 *
 * Gender is written to `student_profiles.gender` when that column exists (job targeting
 * reads it) and always to `campus_demographics.gender`, which exists on every deployment.
 * Equity dashboards only count demographics rows with `consent_at`, so a mandatory
 * self-report here doesn't silently opt a student into equity reporting.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { parseResumeLibrary } from "@/lib/resume/schema"

import { normalizeGender, type GenderId } from "@/lib/profile/requirements-options"

export { GENDER_OPTIONS, normalizeGender, type GenderId } from "@/lib/profile/requirements-options"

export type ApplyGap = "cv" | "gender" | "education" | "skills"

export type StudentRequirements = {
  hasCv: boolean
  gender: GenderId | null
  /** Hard requirements shown in the global banner (CV + gender). */
  missing: ("cv" | "gender")[]
  /** Minimum profile before applying (QA UX-1): the above plus education and 3 skills. */
  applyMissing: ApplyGap[]
}

/** Skills an employer needs to see before a student can apply. */
export const MIN_APPLY_SKILLS = 3

export const APPLY_GAP_LABEL: Record<ApplyGap, string> = {
  cv: "Upload a CV",
  gender: "Add your gender",
  education: "Add your university and degree",
  skills: `Add at least ${MIN_APPLY_SKILLS} skills`,
}

/**
 * Some sign-up paths never created the student_profiles row. Every later save is an update of that
 * row, so without it nothing a student enters is kept (DEV-72, DEV-76 to DEV-79). Creates an empty
 * one, for students only.
 */
export async function ensureStudentRow(admin: SupabaseClient, userId: string) {
  const { data: profile } = await admin.from("profiles").select("role").eq("id", userId).maybeSingle()
  if ((profile as { role?: string | null } | null)?.role !== "student") return false
  const { error } = await admin.from("student_profiles").upsert({ id: userId }, { onConflict: "id", ignoreDuplicates: true })
  if (error) console.error("Could not create the student profile row", error.message)
  return !error
}

export async function readStudentRequirements(admin: SupabaseClient, userId: string): Promise<StudentRequirements> {
  const [cvRes, genderRes, demoRes, eduRes] = await Promise.all([
    admin.from("student_profiles").select("resume_url, resume_document").eq("id", userId).maybeSingle(),
    admin.from("student_profiles").select("gender").eq("id", userId).maybeSingle(),
    admin.from("campus_demographics").select("gender").eq("student_id", userId).maybeSingle(),
    admin.from("student_profiles").select("university, degree, skills").eq("id", userId).maybeSingle(),
  ])
  if (!cvRes.error && !cvRes.data) await ensureStudentRow(admin, userId)
  const cvRow = (cvRes.data || {}) as { resume_url?: string | null; resume_document?: unknown }
  const hasCv = Boolean(cvRow.resume_url?.trim()) || parseResumeLibrary(cvRow.resume_document).length > 0
  const gender =
    normalizeGender(genderRes.error ? null : (genderRes.data as { gender?: string | null } | null)?.gender) ||
    normalizeGender((demoRes.data as { gender?: string | null } | null)?.gender)
  const missing: StudentRequirements["missing"] = []
  if (!hasCv) missing.push("cv")
  const edu = (eduRes.data || {}) as { university?: string | null; degree?: string | null; skills?: unknown }
  // Only a career office asks for gender, so students without a university aren't held up by it (DEV-80).
  if (!gender && edu.university?.trim()) missing.push("gender")

  const skills = Array.isArray(edu.skills) ? edu.skills.filter((x) => typeof x === "string" && x.trim()) : []
  const applyMissing: ApplyGap[] = [...missing]
  // If the select itself failed we can't judge, so don't block on it.
  if (!eduRes.error) {
    if (!edu.university?.trim() || !edu.degree?.trim()) applyMissing.push("education")
    if (skills.length < MIN_APPLY_SKILLS) applyMissing.push("skills")
  }
  return { hasCv, gender, missing, applyMissing }
}

export async function saveStudentGender(admin: SupabaseClient, userId: string, gender: GenderId) {
  // campus_demographics points at student_profiles, so the row has to exist first.
  await ensureStudentRow(admin, userId)
  // Column may not exist on older databases; the demographics row is the source of truth then.
  await admin.from("student_profiles").update({ gender }).eq("id", userId).then(
    () => undefined,
    () => undefined
  )
  const { data: existing } = await admin.from("campus_demographics").select("student_id").eq("student_id", userId).maybeSingle()
  const { error } = existing
    ? await admin.from("campus_demographics").update({ gender }).eq("student_id", userId)
    : await admin.from("campus_demographics").insert({ student_id: userId, gender, source: "self_reported" })
  if (error) throw new Error(error.message)
}
