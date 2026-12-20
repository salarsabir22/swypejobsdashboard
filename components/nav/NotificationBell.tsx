"use client"

import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { enrichNotifications } from "@/lib/notify/enrich"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import { Bell, Megaphone } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { formatStamp, cn } from "@/lib/utils"
import { resolveNotificationPath } from "@/lib/chat-navigation"
import { useAnnouncementUnread } from "@/lib/hooks/use-announcement-unread"
import type { Notification } from "@/types"
import { NavUnreadBadge } from "@/components/nav/NavUnreadBadge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ListRowSkeleton } from "@/components/skeletons"

type PanelCoords = { top: number; left: number; width: number; maxHeight: number }

function measurePanel(button: HTMLElement): PanelCoords {
  const rect = button.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const gutter = 12
  const width = Math.min(360, Math.max(0, vw - gutter * 2))
  const maxLeft = Math.max(gutter, vw - width - gutter)
  const left = Math.min(Math.max(gutter, rect.right - width), maxLeft)
  const top = rect.bottom + 8
  const bottomNav = document.querySelector("nav.fixed.bottom-0")
  const bottomLimit =
    bottomNav instanceof HTMLElement && bottomNav.offsetHeight > 0
      ? bottomNav.getBoundingClientRect().top
      : vh
  const maxHeight = Math.max(0, bottomLimit - top - 8)
  return { top, left, width, maxHeight }
}

export function NotificationBell() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<Notification[]>([])
  // The badge is the real unread total, not just the unread share of the 8 rows shown (QA UX-7).
  const [unreadTotal, setUnreadTotal] = useState(0)
  const [coords, setCoords] = useState<PanelCoords | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  const announcementCount = useAnnouncementUnread()
  const unreadCount = Math.max(unreadTotal, items.filter((n) => !n.is_read).length) + announcementCount

  const placePanel = () => {
    const el = buttonRef.current
    if (!el) return
    setCoords(measurePanel(el))
  }

  const loadItems = async () => {
    setLoading(true)
    const { data: userRes } = await supabase.auth.getUser()
    if (!userRes.user) {
      setItems([])
      setLoading(false)
      return
    }

    const [{ data }, { count }] = await Promise.all([
      supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(8),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userRes.user.id)
        .eq("is_read", false),
    ])

    setItems(await enrichNotifications(supabase, (data || []) as Notification[]))
    setUnreadTotal(count ?? 0)
    setLoading(false)
  }

  useEffect(() => {
    startTransition(() => {
      void loadItems()
    })
    // Mark all as read (or opening one) on the Notifications page updates the badge at once.
    const refresh = () => startTransition(() => void loadItems())
    window.addEventListener("notifications:changed", refresh)
    return () => window.removeEventListener("notifications:changed", refresh)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    placePanel()
    const onWin = () => placePanel()
    window.addEventListener("resize", onWin)
    window.addEventListener("scroll", onWin, true)
    window.visualViewport?.addEventListener("resize", onWin)
    window.visualViewport?.addEventListener("scroll", onWin)
    return () => {
      window.removeEventListener("resize", onWin)
      window.removeEventListener("scroll", onWin, true)
      window.visualViewport?.removeEventListener("resize", onWin)
      window.visualViewport?.removeEventListener("scroll", onWin)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    startTransition(() => {
      void loadItems()
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onDocClick)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDocClick)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const openNotification = async (n: Notification) => {
    if (!n.is_read) {
      await supabase.from("notifications").update({ is_read: true }).eq("id", n.id)
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)))
      setUnreadTotal((prev) => Math.max(0, prev - 1))
    }

    setOpen(false)
    router.push(await resolveNotificationPath(supabase, n))
  }

  return (
    <div className="relative">
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((v) => !v)}
        className="relative h-9 w-9 rounded-full max-lg:h-11 max-lg:w-11 text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
        title="Notifications"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
        {unreadCount > 0 ? (
          <NavUnreadBadge
            count={unreadCount}
            className="absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-background"
          />
        ) : null}
      </Button>

      {open && coords && typeof document !== "undefined"
        ? createPortal(
            <Card
              ref={panelRef}
              role="dialog"
              aria-label="Notifications"
              className="fixed z-[80] flex min-w-0 flex-col overflow-hidden shadow-lg"
              style={{ top: coords.top, left: coords.left, width: coords.width }}
            >
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
                <p className="min-w-0 truncate font-body text-sm text-foreground">Notifications</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOpen(false)
                    router.push("/notifications")
                  }}
                  className="h-7 shrink-0 px-2 text-xs text-muted-foreground"
                >
                  View all
                </Button>
              </div>

              <div
                className="overflow-y-auto overscroll-contain"
                style={{ maxHeight: Math.max(0, coords.maxHeight - 48) }}
              >
                {announcementCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      router.push("/announcements")
                    }}
                    className="flex w-full items-start gap-2.5 border-b border-border bg-primary/[0.04] px-3 py-2.5 text-left hover:bg-sj-lav-2"
                  >
                    <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} />
                    <div className="min-w-0 flex-1">
                      <p className="font-body text-xs font-medium leading-snug text-foreground">
                        {announcementCount} new announcement{announcementCount === 1 ? "" : "s"}
                      </p>
                      <p className="mt-0.5 font-body text-[11px] leading-relaxed text-muted-foreground">
                        From your career office — tap to read and respond.
                      </p>
                    </div>
                    <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  </button>
                ) : null}
                {loading ? (
                  <ListRowSkeleton count={4} className="px-3 py-2" />
                ) : items.length === 0 ? (
                  <p className="px-3 py-4 font-body text-xs text-muted-foreground">No notifications yet.</p>
                ) : (
                  items.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => void openNotification(n)}
                      className="flex w-full items-start gap-2.5 border-b border-border px-3 py-2.5 text-left last:border-b-0 hover:bg-sj-lav-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-body text-xs font-medium leading-snug text-foreground">{n.title}</p>
                        {n.body ? (
                          <p className="mt-0.5 line-clamp-3 break-words font-body text-[11px] leading-relaxed text-muted-foreground">
                            {n.body}
                          </p>
                        ) : null}
                        <p className="mt-1 font-data text-[9px] text-muted-foreground">{formatStamp(n.created_at)}</p>
                      </div>
                      <span
                        className={cn(
                          "mt-1 size-1.5 shrink-0 rounded-full",
                          n.is_read ? "bg-border" : "bg-primary"
                        )}
                        aria-hidden
                      />
                    </button>
                  ))
                )}
              </div>
            </Card>,
            document.body
          )
        : null}
    </div>
  )
}
