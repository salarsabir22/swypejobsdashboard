import type { SupabaseClient } from "@supabase/supabase-js"

const SWIPE_PAGE_SIZE = 1000

export async function getSwipedJobIds(supabase: SupabaseClient, studentId: string): Promise<string[]> {
  const ids = new Set<string>()

  for (let offset = 0; ; offset += SWIPE_PAGE_SIZE) {
    const { data, error } = await supabase
      .from("job_swipes")
      .select("job_id")
      .eq("student_id", studentId)
      .order("job_id", { ascending: true })
      .range(offset, offset + SWIPE_PAGE_SIZE - 1)

    if (error) throw new Error(`Could not load your previous swipes: ${error.message}`)
    const rows = (data || []) as { job_id: string }[]
    for (const row of rows) ids.add(row.job_id)
    if (rows.length < SWIPE_PAGE_SIZE) break
  }

  return [...ids]
}
