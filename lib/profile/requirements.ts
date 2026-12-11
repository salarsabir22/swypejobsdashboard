/**
 * Mandatory student profile fields: a CV and gender.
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

export type StudentRequirements = { hasCv: boolean; gender: GenderId | null; missing: ("cv" | "gender")[] }

export async function readStudentRequirements(admin: SupabaseClient, userId: string): Promise<StudentRequirements> {
  const [cvRes, genderRes, demoRes] = await Promise.all([
    admin.from("student_profiles").select("resume_url, resume_document").eq("id", userId).maybeSingle(),
    admin.from("student_profiles").select("gender").eq("id", userId).maybeSingle(),
    admin.from("campus_demographics").select("gender").eq("student_id", userId).maybeSingle(),
  ])
  const cvRow = (cvRes.data || {}) as { resume_url?: string | null; resume_document?: unknown }
  const hasCv = Boolean(cvRow.resume_url?.trim()) || parseResumeLibrary(cvRow.resume_document).length > 0
  const gender =
    normalizeGender(genderRes.error ? null : (genderRes.data as { gender?: string | null } | null)?.gender) ||
    normalizeGender((demoRes.data as { gender?: string | null } | null)?.gender)
  const missing: StudentRequirements["missing"] = []
  if (!hasCv) missing.push("cv")
  if (!gender) missing.push("gender")
  return { hasCv, gender, missing }
}

export async function saveStudentGender(admin: SupabaseClient, userId: string, gender: GenderId) {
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
