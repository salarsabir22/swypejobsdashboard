import type { createClient } from "@/lib/supabase/server"
import { effectiveStage } from "@/lib/match/fit"

type Client = Awaited<ReturnType<typeof createClient>>
type PairRow = { job_id: string; student_id: string }
type MatchRow = PairRow & { pipeline_status?: string | null; is_archived?: boolean | null; is_shortlisted?: boolean | null }

export type JobStats = {
  applications: number
  /** Every open chat for the job, including people you reached out to who never applied. */
  matches: number
  views: number
  /** Applicants you decided on, and applicants you're now chatting with. Never above applications. */
  reviewedApplicants: number
  matchedApplicants: number
}

/**
 * Applications, reviewed candidates and matches per job for one employer. Shared by
 * All jobs and Insights so both pages always show the same numbers.
 */
export async function loadRecruiterJobStats(supabase: Client, recruiterId: string, jobIds: string[]) {
  const empty = { data: [] as never[] }
  const [appResult, matchResult, viewResult] = await Promise.all([
    jobIds.length
      ? supabase.from("job_swipes").select("job_id, student_id").in("job_id", jobIds).eq("direction", "right").limit(4000)
      : Promise.resolve(empty),
    jobIds.length
      ? supabase
          .from("matches")
          .select("job_id, student_id, pipeline_status, is_archived, is_shortlisted")
          .eq("recruiter_id", recruiterId)
          .in("job_id", jobIds)
          .limit(4000)
      : Promise.resolve(empty),
    jobIds.length
      ? supabase.from("candidate_swipes").select("job_id, student_id").eq("recruiter_id", recruiterId).in("job_id", jobIds).limit(4000)
      : Promise.resolve(empty),
  ])

  const perJob: Record<string, JobStats> = {}
  const bump = (jobId: string, key: keyof JobStats) => {
    perJob[jobId] ||= { applications: 0, matches: 0, views: 0, reviewedApplicants: 0, matchedApplicants: 0 }
    perJob[jobId][key]++
  }
  const applied = new Set<string>()
  for (const s of (appResult.data || []) as PairRow[]) {
    const key = `${s.job_id}:${s.student_id}`
    if (applied.has(key)) continue
    applied.add(key)
    bump(s.job_id, "applications")
  }
  const matches = (matchResult.data || []) as MatchRow[]
  // Matches can include people an employer found and invited, so "matches" can pass
  // "applications". Rates and the funnel use the applicant-only counts, which can't (QA, Dec 16).
  let matchedApplicants = 0
  for (const m of matches) {
    bump(m.job_id, "matches")
    if (applied.has(`${m.job_id}:${m.student_id}`)) {
      bump(m.job_id, "matchedApplicants")
      matchedApplicants++
    }
  }
  // "Reviewed" = candidates you decided on for a job. A mutual match is always a reviewed
  // candidate, so union both sources by job + student; reviewed can never trail matches (QA DATA-7).
  const reviewed = new Set<string>()
  let reviewedApplicants = 0
  for (const v of [...((viewResult.data || []) as PairRow[]), ...matches]) {
    const key = `${v.job_id}:${v.student_id}`
    if (reviewed.has(key)) continue
    reviewed.add(key)
    bump(v.job_id, "views")
    if (applied.has(key)) {
      bump(v.job_id, "reviewedApplicants")
      reviewedApplicants++
    }
  }

  const stages: Record<string, number> = {}
  for (const m of matches) {
    if (m.is_archived) continue
    const stage = effectiveStage(m)
    stages[stage] = (stages[stage] || 0) + 1
  }

  return {
    perJob,
    stages,
    totals: {
      applications: applied.size,
      matches: matches.length,
      reviewed: reviewed.size,
      reviewedApplicants,
      matchedApplicants,
    },
  }
}
