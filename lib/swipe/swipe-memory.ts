/**
 * Discover keeps a local list of job ids the student already swiped, so a refresh doesn't replay
 * cards before the server list loads. The key must stay in step with swipeMemoryKey() in
 * app/(main)/discover/StudentDiscoverView.tsx.
 */
export function swipeMemoryKey(userId: string) {
  return `swype-seen-job-ids:${userId}`
}

/** Let a job come back to Discover, e.g. after the student removes it from Saved. */
export function forgetSwipedJob(userId: string, jobId: string) {
  if (typeof window === "undefined") return
  try {
    const raw = window.localStorage.getItem(swipeMemoryKey(userId))
    const ids = raw ? (JSON.parse(raw) as unknown) : []
    if (!Array.isArray(ids)) return
    window.localStorage.setItem(swipeMemoryKey(userId), JSON.stringify(ids.filter((id) => id !== jobId)))
  } catch {
    /* storage blocked or malformed: nothing to forget */
  }
}
