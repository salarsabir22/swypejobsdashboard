"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Bell, Briefcase, CalendarDays, GraduationCap, MessageSquare, UserRound, type LucideIcon } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import type { Notification } from "@/types"
import { cn, formatStamp } from "@/lib/utils"
import { pkDayKey } from "@/lib/datetime"
import { resolveNotificationPath } from "@/lib/chat-navigation"
import { enrichNotifications } from "@/lib/notify/enrich"
import { PushOptIn } from "@/components/nav/PushOptIn"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { NotificationListSkeleton } from "@/components/skeletons"

type Filter = { label: string; types: string[] }

/** Filter pills per role, built from the types the app writes. A pill shows only when it has rows. */
const FILTERS: Record<string, Filter[]> = {
  student: [
    { label: "Applications", types: ["pipeline_update", "application_status", "candidate_shortlisted"] },
    { label: "Jobs", types: ["job_match", "new_jobs_digest", "job_invite"] },
    { label: "Messages", types: ["match", "interview_request", "campus_message"] },
    { label: "Events", types: ["campus_event", "appointment"] },
  ],
  recruiter: [
    { label: "Applicants", types: ["candidate_interested", "applications_milestone"] },
    { label: "Messages", types: ["match", "interview_request", "campus_message"] },
    { label: "Campus decisions", types: ["job_review", "job_edited_by_campus", "campus_partnership", "campus_account"] },
  ],
  university: [
    { label: "Approvals", types: ["job_review", "campus_partnership"] },
    { label: "Appointments", types: ["appointment"] },
    { label: "Events", types: ["campus_event"] },
  ],
}

const INTRO: Record<string, string> = {
  student: "Updates on your applications, chats and events.",
  recruiter: "New applicants, replies and career center decisions.",
  university: "What needs you, and what changed.",
}

const SETTINGS_HREF: Record<string, string> = { student: "/profile/details#account", recruiter: "/profile" }

function iconFor(type: string): LucideIcon {
  if (type === "match" || type === "interview_request" || type === "campus_message") return MessageSquare
  if (type === "campus_event" || type === "appointment") return CalendarDays
  if (type === "candidate_interested" || type === "applications_milestone" || type.startsWith("profile_")) return UserRound
  if (type.startsWith("campus_")) return GraduationCap
  if (type.startsWith("job_") || type === "new_jobs_digest" || type === "pipeline_update" || type === "application_status" || type === "candidate_shortlisted") {
    return Briefcase
  }
  return Bell
}

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Notification[]>([])
  const [chatUnreadCount, setChatUnreadCount] = useState(0)
  const [role, setRole] = useState<string | null>(null)
  const [filter, setFilter] = useState("All")
  const [actingId, setActingId] = useState<string | null>(null)

  // The real unread total (the list shows the latest 50), the same number the bell shows.
  const [unreadTotal, setUnreadTotal] = useState(0)
  const unreadCount = Math.max(unreadTotal, items.filter((n) => !n.is_read).length)

  const roleFilters = useMemo(
    () => (FILTERS[role ?? ""] ?? []).filter((f) => items.some((n) => f.types.includes(n.type))),
    [role, items]
  )
  const visible = useMemo(() => {
    if (filter === "Unread") return items.filter((n) => !n.is_read)
    const picked = roleFilters.find((f) => f.label === filter)
    return picked ? items.filter((n) => picked.types.includes(n.type)) : items
  }, [filter, items, roleFilters])
  const settingsHref = SETTINGS_HREF[role ?? ""]

  // Today / Yesterday / Earlier, as in the design.
  const groups = useMemo(() => {
    // Pakistan calendar days, not the device's: today's items were filed under Yesterday on UTC.
    const now = new Date()
    const today = pkDayKey(now)
    const yesterday = pkDayKey(new Date(now.getTime() - 86_400_000))
    const buckets: { label: string; rows: Notification[] }[] = [
      { label: "Today", rows: [] },
      { label: "Yesterday", rows: [] },
      { label: "Earlier", rows: [] },
    ]
    for (const n of visible) {
      const day = pkDayKey(n.created_at)
      buckets[day === today ? 0 : day === yesterday ? 1 : 2].rows.push(n)
    }
    return buckets.filter((b) => b.rows.length)
  }, [visible])

  const markAllRead = async () => {
    const { data } = await supabase.auth.getUser()
    if (!data.user) return
    // Every unread notification, not just the 50 on screen (the bell stayed at 11).
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", data.user.id).eq("is_read", false)
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })))
    setUnreadTotal(0)
    window.dispatchEvent(new Event("notifications:changed"))
  }

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.auth.getUser()
      const user = data.user
      if (!user) {
        setItems([])
        setLoading(false)
        return
      }

      const [{ data: notifications }, { count }, { data: profile }] = await Promise.all([
        supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false),
        supabase.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      ])
      setRole((profile?.role as string | null) ?? null)
      setUnreadTotal(count ?? 0)

      try {
        const res = await fetch("/api/chat/unread")
        const chat = (await res.json().catch(() => ({}))) as { totalUnreadCount?: number }
        setChatUnreadCount(Number(chat.totalUnreadCount ?? 0))
      } catch {
        setChatUnreadCount(0)
      }

      setItems(await enrichNotifications(supabase, (notifications || []) as Notification[]))
      setLoading(false)
    }
    void load()
  }, [supabase])

  const actOnNotification = async (n: Notification) => {
    setActingId(n.id)
    if (!n.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", n.id)
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
      setUnreadTotal((prev) => Math.max(0, prev - 1))
      window.dispatchEvent(new Event("notifications:changed"))
    }

    router.push(await resolveNotificationPath(supabase, n))
    setActingId(null)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.375rem] font-bold tracking-[-0.02em] text-sj-ink sm:text-[1.5rem]">Notifications</h1>
          {INTRO[role ?? ""] ? <p className="mt-1 text-sm text-sj-muted">{INTRO[role ?? ""]}</p> : null}
          <p className="mt-1 text-sm text-sj-muted" role="status">
            {loading ? "Checking for updates…" : unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
            {chatUnreadCount > 0 ? ` · ${chatUnreadCount} unread chat message${chatUnreadCount > 1 ? "s" : ""}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {unreadCount > 0 ? (
            <Button variant="outline" className="h-11 rounded-full sm:h-9" onClick={() => void markAllRead()}>
              Mark all as read
            </Button>
          ) : null}
          {settingsHref ? (
            <Button asChild variant="outline" className="h-11 rounded-full sm:h-9">
              <Link href={settingsHref}>Notification settings</Link>
            </Button>
          ) : null}
        </div>
      </div>
      <PushOptIn />

      {!loading && items.length ? (
        <div role="group" aria-label="Filter notifications" className="flex flex-wrap gap-2">
          {["All", "Unread", ...roleFilters.map((f) => f.label)].map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={filter === label}
              onClick={() => setFilter(label)}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:min-h-9",
                filter === label
                  ? "border-sj-ink bg-sj-ink font-semibold text-white"
                  : "border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink"
              )}
            >
              {label}
              {label === "Unread" && unreadCount > 0 ? ` · ${unreadCount}` : null}
            </button>
          ))}
        </div>
      ) : null}

      {loading ? (
        <NotificationListSkeleton />
      ) : items.length === 0 ? (
        <Card>
          <CardHeader className="text-center">
            <CardTitle>Nothing new yet</CardTitle>
            <CardDescription>Updates on applications, chats and events will show up here.</CardDescription>
          </CardHeader>
        </Card>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-sj-line bg-white px-5 py-8 text-center text-sm text-sj-muted">
          {filter !== "Unread"
            ? "Nothing here."
            : unreadCount > 0
              ? "Your unread notifications are older than the ones listed here."
              : "Nothing unread."}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.label} aria-labelledby={`n-${group.label}`} className="overflow-hidden rounded-2xl border border-sj-line bg-white">
            <h2 id={`n-${group.label}`} className="border-b border-sj-line px-4 py-3 text-[0.8125rem] font-semibold text-sj-muted">
              {group.label}
            </h2>
            <div className="divide-y divide-sj-line">
              {group.rows.map((n) => {
                const Icon = iconFor(n.type)
                return (
                  <Button
                    key={n.id}
                    type="button"
                    variant="ghost"
                    loading={actingId === n.id}
                    onClick={() => void actOnNotification(n)}
                    className="h-auto w-full items-start justify-start gap-3 whitespace-normal rounded-none px-4 py-4 text-left"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]",
                        n.is_read ? "border border-sj-line bg-white text-sj-ink-2" : "bg-sj-lav text-sj-violet-deep"
                      )}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.8} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[0.9375rem] text-sj-ink ${n.is_read ? "font-medium" : "font-semibold"}`}>{n.title}</span>
                      {n.body ? <span className="mt-0.5 block line-clamp-2 text-sm font-normal text-sj-muted">{n.body}</span> : null}
                    </span>
                    <span className="shrink-0 text-xs font-normal text-sj-muted">{formatStamp(n.created_at)}</span>
                    <span
                      aria-hidden
                      className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", n.is_read ? "bg-transparent" : "bg-sj-violet")}
                    />
                    <span className="sr-only">{n.is_read ? "Read" : "Unread"}</span>
                  </Button>
                )
              })}
            </div>
          </section>
        ))
      )}
    </div>
  )
}
