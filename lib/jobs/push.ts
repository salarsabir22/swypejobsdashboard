/**
 * In-app notice to students who match a live job. Capped so one posting cannot fan out unbounded.
 * Skips anyone already notified for this job.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { studentEligibility, type TargetableStudent } from "@/lib/jobs/targeting"
import { sameCampus } from "@/lib/jobs/curation"
import { profileMatch } from "@/lib/match/fit"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any, any, any>

const CAP = 150

/**
 * DEV-48: "matches your profile" must mean the student has at least this share of the job's
 * required skills. Being eligible (campus, year, CGPA) alone is not a match.
 */
export const MIN_NOTIFY_MATCH_PERCENT = 50

type SkillJob = { required_skills?: string[] | null; location?: string | null; is_remote?: boolean | null }
type SkillStudent = { skills?: string[] | null; tools?: string[] | null; preferred_locations?: string[] | null }

/** Is the job a real skills match for the student? Jobs that list no skills fall back to eligibility. */
export function skillsMatchForNotice(job: SkillJob, student: SkillStudent) {
  const requiredSkills = (job.required_skills || []).filter((s) => s && s.trim())
  if (!requiredSkills.length) return true
  const match = profileMatch({
    studentSkills: student.skills,
    studentTools: student.tools,
    jobSkills: requiredSkills,
    jobLocation: job.location,
    studentLocations: student.preferred_locations,
    remote: Boolean(job.is_remote),
  })
  return match !== null && match.percent >= MIN_NOTIFY_MATCH_PERCENT
}

/** `university` limits the notice to one campus (used when that campus approves the job). */
export async function pushJobToMatches(admin: Client, jobId: string, university?: string | null) {
  const full = "id, title, is_active, recruiter_id, required_semesters, degree_programs, graduation_years, min_cgpa, experience_level, alumni_only, target_genders, departments, location_preferences, required_skills, location, is_remote"
  let jobRes = await admin.from("jobs").select(full).eq("id", jobId).maybeSingle()
  if (jobRes.error) {
    jobRes = await admin.from("jobs").select("id, title, is_active, recruiter_id, required_semesters").eq("id", jobId).maybeSingle()
  }
  const job = jobRes.data
  if (jobRes.error || !job?.is_active) return { notified: 0 }

  const { data: students } = await admin
    .from("student_profiles")
    .select("*")
    .limit(800)
  const { data: prior } = await admin.from("notifications").select("user_id").eq("type", "job_match").contains("data", { job_id: jobId }).limit(1000)
  const already = new Set((prior || []).map((row) => row.user_id as string))

  const matches = (students || []).filter((student) => {
    if (already.has(student.id)) return false
    if (university && !sameCampus((student as { university?: string | null }).university, university)) return false
    if (!studentEligibility(job, student as TargetableStudent).eligible) return false
    return skillsMatchForNotice(job as SkillJob, student as SkillStudent)
  }).slice(0, CAP)

  if (!matches.length) return { notified: 0 }
  const rows = matches.map((student) => ({
    user_id: student.id,
    type: "job_match",
    title: "A new role matches your profile",
    body: `${job.title} is open to people with your background.`,
    data: { job_id: jobId, recruiter_id: job.recruiter_id },
  }))
  const { error: insertError } = await admin.from("notifications").insert(rows)
  if (insertError) return { notified: 0 }
  return { notified: rows.length }
}
