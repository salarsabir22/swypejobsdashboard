import type { createClient } from "@/lib/supabase/server"

type Client = Awaited<ReturnType<typeof createClient>>
type JobIdRow = { job_id: string }
type PairRow = { job_id: string; student_id: string }
type MatchRow = PairRow & { pipeline_status?: string | null; is_archived?: boolean | null }

export type JobStats = { applications: number; matches: number; views: number }

/**
 * Applications, reviewed candidates and matches per job for one employer. Shared by
 * All jobs and Insights so both pages always show the same numbers.
 */
export async function loadRecruiterJobStats(supabase: Client, recruiterId: string, jobIds: string[]) {
  const empty = { data: [] as never[] }
  const [appResult, matchResult, viewResult] = await Promise.all([
    jobIds.length
      ? supabase.from("job_swipes").select("job_id").in("job_id", jobIds).eq("direction", "right").limit(4000)
      : Promise.resolve(empty),
    jobIds.length
      ? supabase
          .from("matches")
          .select("job_id, student_id, pipeline_status, is_archived")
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
    perJob[jobId] ||= { applications: 0, matches: 0, views: 0 }
    perJob[jobId][key]++
  }
  for (const s of (appResult.data || []) as JobIdRow[]) bump(s.job_id, "applications")
  const matches = (matchResult.data || []) as MatchRow[]
  for (const m of matches) bump(m.job_id, "matches")
  // "Reviewed" = candidates you decided on for a job. A mutual match is always a reviewed
  // candidate, so union both sources by job + student; reviewed can never trail matches (QA DATA-7).
  const reviewed = new Set<string>()
  for (const v of [...((viewResult.data || []) as PairRow[]), ...matches]) {
    const key = `${v.job_id}:${v.student_id}`
    if (reviewed.has(key)) continue
    reviewed.add(key)
    bump(v.job_id, "views")
  }

  const stages: Record<string, number> = {}
  for (const m of matches) {
    if (m.is_archived) continue
    const stage = m.pipeline_status || "chatting"
    stages[stage] = (stages[stage] || 0) + 1
  }

  return {
    perJob,
    stages,
    totals: {
      applications: (appResult.data || []).length,
      matches: matches.length,
      reviewed: reviewed.size,
    },
  }
}
