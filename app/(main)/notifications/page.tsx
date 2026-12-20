"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import type { Notification } from "@/types"
import { formatStamp } from "@/lib/utils"
import { pkDayKey } from "@/lib/datetime"
import { resolveNotificationPath } from "@/lib/chat-navigation"
import { enrichNotifications } from "@/lib/notify/enrich"
import { PushOptIn } from "@/components/nav/PushOptIn"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { NotificationListSkeleton } from "@/components/skeletons"

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<Notification[]>([])
  const [chatUnreadCount, setChatUnreadCount] = useState(0)
  const [actingId, setActingId] = useState<string | null>(null)

  // The real unread total (the list shows the latest 50), the same number the bell shows.
  const [unreadTotal, setUnreadTotal] = useState(0)
  const unreadCount = Math.max(unreadTotal, items.filter((n) => !n.is_read).length)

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
    for (const n of items) {
      const day = pkDayKey(n.created_at)
      buckets[day === today ? 0 : day === yesterday ? 1 : 2].rows.push(n)
    }
    return buckets.filter((b) => b.rows.length)
  }, [items])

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

      const [{ data: notifications }, { count }] = await Promise.all([
        supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_read", false),
      ])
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
          <p className="mt-1 text-sm text-sj-muted">
            {loading ? "Checking for updates…" : unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
            {chatUnreadCount > 0 ? ` · ${chatUnreadCount} unread chat message${chatUnreadCount > 1 ? "s" : ""}` : ""}
          </p>
        </div>
        {unreadCount > 0 ? (
          <Button variant="outline" className="rounded-full" onClick={() => void markAllRead()}>
            Mark all as read
          </Button>
        ) : null}
      </div>
      <PushOptIn />

      {loading ? (
        <NotificationListSkeleton />
      ) : items.length === 0 ? (
        <Card>
          <CardHeader className="text-center">
            <CardTitle>Nothing new yet</CardTitle>
            <CardDescription>Updates on applications, chats and events will show up here.</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        groups.map((group) => (
          <section key={group.label} aria-labelledby={`n-${group.label}`} className="space-y-2">
            <h2 id={`n-${group.label}`} className="text-[0.8125rem] font-semibold text-sj-muted">
              {group.label}
            </h2>
            <Card>
              <CardContent className="divide-y divide-sj-line p-0">
                {group.rows.map((n) => (
                  <Button
                    key={n.id}
                    type="button"
                    variant="ghost"
                    loading={actingId === n.id}
                    onClick={() => void actOnNotification(n)}
                    className="h-auto w-full items-start justify-start gap-3 whitespace-normal rounded-none px-5 py-4 text-left"
                  >
                    <span
                      aria-hidden
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.is_read ? "bg-transparent" : "bg-sj-violet"}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[0.9375rem] text-sj-ink ${n.is_read ? "font-medium" : "font-semibold"}`}>{n.title}</span>
                      {n.body ? <span className="mt-0.5 block line-clamp-2 text-sm font-normal text-sj-muted">{n.body}</span> : null}
                    </span>
                    <span className="shrink-0 text-xs font-normal text-sj-muted">{formatStamp(n.created_at)}</span>
                    <span className="sr-only">{n.is_read ? "Read" : "Unread"}</span>
                  </Button>
                ))}
              </CardContent>
            </Card>
          </section>
        ))
      )}
    </div>
  )
}
