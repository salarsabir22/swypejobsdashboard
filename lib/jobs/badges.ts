import { skillOverlap } from "@/lib/match/fit"
import { parseScreeningQuestions } from "@/lib/jobs/screening"

export function jobRequiresVideo(job: { screening_questions?: unknown } | null | undefined) {
  return parseScreeningQuestions(job?.screening_questions).some((q) => q.type === "video" && q.required)
}

export function skillMatchPercent(studentSkills: string[] | null | undefined, jobSkills: string[] | null | undefined) {
  const required = (jobSkills || []).map((s) => s.trim()).filter(Boolean)
  if (!required.length) return null
  const matched = skillOverlap(studentSkills, required)
  return Math.round((matched.length / required.length) * 100)
}

export function fitEncouragement(opts: { matchPercent?: number | null }) {
  const pct = opts.matchPercent ?? null
  if (pct == null) return null
  if (pct >= 80) return "You'd be a top applicant"
  if (pct >= 45) return `Your profile matches ${pct}% for this job`
  return null
}

export function isEarlyApplicant(applicationCount: number | null | undefined) {
  if (applicationCount == null) return false
  return applicationCount >= 0 && applicationCount < 5
}
