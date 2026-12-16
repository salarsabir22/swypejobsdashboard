import type { SupabaseClient } from "@supabase/supabase-js"
import type { Notification } from "@/types"

type Data = { job_id?: string; student_id?: string } | null | undefined

/**
 * The database writes employer application alerts as "Candidate interested · A candidate
 * applied to your job." with the job and student ids in `data`. Name both when showing them,
 * e.g. "Ayesha Khan applied · Brand Intern". Works for rows already stored; anything we
 * can't look up keeps its original text.
 */
export async function enrichNotifications(supabase: SupabaseClient, rows: Notification[]): Promise<Notification[]> {
  const generic = rows.filter((n) => n.type === "candidate_interested")
  if (!generic.length) return rows

  const dataOf = (n: Notification) => (n as unknown as { data?: Data }).data
  const studentIds = [...new Set(generic.map((n) => dataOf(n)?.student_id).filter(Boolean) as string[])]
  const jobIds = [...new Set(generic.map((n) => dataOf(n)?.job_id).filter(Boolean) as string[])]

  const [people, jobs] = await Promise.all([
    studentIds.length
      ? supabase.from("profiles").select("id, full_name").in("id", studentIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    jobIds.length
      ? supabase.from("jobs").select("id, title").in("id", jobIds)
      : Promise.resolve({ data: [] as { id: string; title: string | null }[] }),
  ])
  const nameById = new Map((people.data || []).map((p) => [p.id, p.full_name]))
  const titleById = new Map((jobs.data || []).map((j) => [j.id, j.title]))

  return rows.map((n) => {
    if (n.type !== "candidate_interested") return n
    const data = dataOf(n)
    const name = data?.student_id ? nameById.get(data.student_id)?.trim() : null
    const job = data?.job_id ? titleById.get(data.job_id)?.trim() : null
    if (!name && !job) return n
    return {
      ...n,
      title: `${name || "A candidate"} applied${job ? ` to ${job}` : ""}`,
      body: "Open their profile to review and decide.",
    }
  })
}
