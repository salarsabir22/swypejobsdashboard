"use client"

import { useEffect, useState } from "react"

/** Fired after a review decision is saved. */
export const APPROVALS_CHANGED_EVENT = "approvals:changed"
const MAX_AGE = 60_000

let cached: { at: number; value: Promise<number> } | null = null

/** One request shared by every sidebar on the page (desktop and mobile menu). */
function pendingApprovals(maxAge: number) {
  if (!cached || Date.now() - cached.at > maxAge) {
    cached = {
      at: Date.now(),
      value: fetch("/api/campus/pending-count")
        .then(async (res) => (res.ok ? Number(((await res.json()) as { pending?: number }).pending ?? 0) : 0))
        .catch(() => 0),
    }
  }
  return cached.value
}

export function usePendingApprovals(enabled: boolean) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const load = (maxAge: number) => void pendingApprovals(maxAge).then((value) => !cancelled && setCount(value))
    const onFocus = () => load(MAX_AGE)
    // A short age, not zero: every sidebar hears the event, and one request is enough.
    const onChanged = () => load(250)
    load(MAX_AGE)
    window.addEventListener("focus", onFocus)
    window.addEventListener(APPROVALS_CHANGED_EVENT, onChanged)
    return () => {
      cancelled = true
      window.removeEventListener("focus", onFocus)
      window.removeEventListener(APPROVALS_CHANGED_EVENT, onChanged)
    }
  }, [enabled])
  return enabled ? count : 0
}
