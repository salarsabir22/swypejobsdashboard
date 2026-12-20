"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { createClient } from "@/lib/supabase/client"
import { useChatUnread } from "@/lib/hooks/use-chat-unread"
import { pkDayKey } from "@/lib/datetime"

const WEEK = 7 * 24 * 60 * 60 * 1000

type Week = { applied: number; saved: number; passed: number; closing: number; offers: number }

/** Beside the swipe card: your last 7 days, and what is waiting for an answer from you. */
export function DiscoverWeekRail({ userId, refreshKey }: { userId: string; refreshKey: number }) {
  const chatUnread = useChatUnread()
  const [week, setWeek] = useState<Week | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const supabase = createClient()
      const since = new Date(Date.now() - WEEK).toISOString()
      const count = (direction: string) =>
        supabase
          .from("job_swipes")
          .select("job_id", { count: "exact", head: true })
          .eq("student_id", userId)
          .eq("direction", direction)
          .gte("created_at", since)
      const [applied, saved, passed, savedJobs, offers] = await Promise.all([
        count("right"),
        count("saved"),
        count("left"),
        supabase.from("job_swipes").select("jobs(application_deadline, is_active)").eq("student_id", userId).eq("direction", "saved").limit(200),
        supabase.from("matches").select("id", { count: "exact", head: true }).eq("student_id", userId).eq("pipeline_status", "offer"),
      ])
      if (cancelled) return
      setFailed(Boolean(applied.error || saved.error || passed.error))
      const today = pkDayKey()
      const inAWeek = pkDayKey(new Date(Date.now() + WEEK))
      const closing = (savedJobs.data || []).filter((row) => {
        const job = (Array.isArray(row.jobs) ? row.jobs[0] : row.jobs) as { application_deadline?: string | null; is_active?: boolean } | null
        const deadline = job?.application_deadline?.slice(0, 10)
        return Boolean(job?.is_active && deadline && deadline >= today && deadline <= inAWeek)
      }).length
      setWeek({ applied: applied.count || 0, saved: saved.count || 0, passed: passed.count || 0, closing, offers: offers.count || 0 })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [userId, refreshKey])

  const waiting = [
    { n: week?.offers || 0, one: "offer to answer", many: "offers to answer", href: "/matches" },
    { n: chatUnread, one: "unread message", many: "unread messages", href: "/chat" },
    { n: week?.closing || 0, one: "saved job closes this week", many: "saved jobs close this week", href: "/saved" },
  ].filter((row) => row.n > 0)

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Your last 7 days</h2>
          {failed ? (
            <p className="text-sm text-sj-muted">Couldn’t load your numbers. Refresh to try again.</p>
          ) : (
            <dl className="grid grid-cols-3 gap-3">
              {(
                [
                  ["Applied", week?.applied],
                  ["Saved", week?.saved],
                  ["Passed", week?.passed],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="mt-1 text-[0.8125rem] text-sj-muted">{label}</dt>
                  <dd className="font-display text-2xl font-bold tabular-nums text-sj-ink">{value ?? "–"}</dd>
                </div>
              ))}
            </dl>
          )}
          <Link href="/matches" className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-ink underline-offset-2 hover:underline">
            See all applications →
          </Link>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-3 p-6">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Waiting on you</h2>
          {waiting.length ? (
            <ul className="divide-y divide-sj-line">
              {waiting.map((row) => (
                <li key={row.href}>
                  <Link href={row.href} className="group flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-sj-ink">
                      <strong className="tabular-nums">{row.n}</strong> {row.n === 1 ? row.one : row.many}
                    </span>
                    <span className="font-semibold text-sj-ink group-hover:underline">Open →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-sj-muted">{week ? "Nothing right now. Replies and offers show up here." : "Checking…"}</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
