import { createAdminClient } from "@/lib/supabase/admin"

export type DirectoryStage = "none" | "applied" | "shortlisted" | "interview" | "offer" | "hired"
export type DirectoryProgress = { applications: number; stage: DirectoryStage }

const ORDER: DirectoryStage[] = ["none", "applied", "shortlisted", "interview", "offer", "hired"]
const PAGE = 1000
const MAX_PAGES = 20

/**
 * Applications and furthest hiring stage for one page of the student directory.
 * Returns null when the numbers can't be read in full, so the page shows "—" instead of a wrong count.
 * Call it only after the page has checked the viewer's campus access: it reads with the service client.
 */
export async function loadDirectoryProgress(studentIds: string[]): Promise<Record<string, DirectoryProgress> | null> {
  if (!studentIds.length) return {}
  const admin = createAdminClient()
  const progress: Record<string, DirectoryProgress> = Object.fromEntries(
    studentIds.map((id) => [id, { applications: 0, stage: "none" as DirectoryStage }])
  )

  // Applied = right swipes, the same count as Jobs and applications.
  let complete = false
  for (let page = 0; page < MAX_PAGES && !complete; page++) {
    const { data, error } = await admin
      .from("job_swipes")
      .select("student_id, job_id")
      .in("student_id", studentIds)
      .eq("direction", "right")
      .order("student_id")
      .order("job_id")
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) return null
    for (const row of (data || []) as { student_id: string }[]) {
      const entry = progress[row.student_id]
      if (!entry) continue
      entry.applications += 1
      if (entry.stage === "none") entry.stage = "applied"
    }
    complete = (data || []).length < PAGE
  }
  if (!complete) return null

  complete = false
  for (let page = 0; page < MAX_PAGES && !complete; page++) {
    const { data, error } = await admin
      .from("matches")
      .select("student_id, job_id, pipeline_status, is_shortlisted")
      .in("student_id", studentIds)
      .order("student_id")
      .order("job_id")
      .range(page * PAGE, page * PAGE + PAGE - 1)
    if (error) return null
    for (const row of (data || []) as { student_id: string; pipeline_status: string | null; is_shortlisted: boolean | null }[]) {
      const entry = progress[row.student_id]
      if (!entry) continue
      const status = ORDER.find((stage) => stage === row.pipeline_status)
      const stage: DirectoryStage = status || (row.is_shortlisted ? "shortlisted" : "none")
      if (ORDER.indexOf(stage) > ORDER.indexOf(entry.stage)) entry.stage = stage
    }
    complete = (data || []).length < PAGE
  }
  return complete ? progress : null
}
