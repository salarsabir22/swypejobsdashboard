"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { CalendarDays, ChevronLeft, ChevronRight, Handshake, MapPin, Video } from "lucide-react"
import { CALENDAR_KIND_LABEL, type CalendarItem, type CalendarItemKind } from "@/lib/campus/calendar-types"
import { humanLabel } from "@/lib/status-label"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { APP_TIMEZONE, formatPkTime, pkDayKey } from "@/lib/datetime"

const KINDS: CalendarItemKind[] = ["event", "advising", "interview"]
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

/** Monochrome markers (color lock): filled = event, outlined = advising, muted = interview. */
const MARKER: Record<CalendarItemKind, string> = {
  event: "bg-primary text-primary-foreground border-primary",
  advising: "bg-background text-foreground border-foreground",
  interview: "bg-muted text-foreground border-border",
}
const KIND_ICON = { event: CalendarDays, advising: Handshake, interview: Video } as const

/** Grid cells are plain calendar dates (local fields). */
function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

/** Items are instants: file them under their Pakistan calendar day, not the device's. */
const itemDay = (iso: string) => pkDayKey(iso)

function shiftMonth(monthKey: string, delta: number) {
  const [y, m] = monthKey.split("-").map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

/** One 12-hour format in campus time everywhere (the grid said 14:00, the agenda 9:00 AM). */
function timeLabel(item: CalendarItem) {
  const s = formatPkTime(item.start)
  if (!item.end) return s
  return `${s} – ${formatPkTime(item.end)}`
}

export function UnifiedCalendar({
  items,
  monthKey,
  basePath,
  extraQuery = "",
}: {
  items: CalendarItem[]
  monthKey: string
  /** Page path used for month navigation links. */
  basePath: string
  /** Extra query string to keep (e.g. "campus=LUMS"), without a leading "?" or "&". */
  extraQuery?: string
}) {
  const [enabled, setEnabled] = useState<Set<CalendarItemKind>>(() => new Set(KINDS))
  // Captured once so render stays pure; the page is server-rendered per request anyway.
  const [now] = useState(() => Date.now())
  const todayKey = pkDayKey(new Date(now))
  const [selected, setSelected] = useState<string>(() => (todayKey.startsWith(monthKey) ? todayKey : `${monthKey}-01`))

  const visible = useMemo(() => items.filter((item) => enabled.has(item.kind)), [items, enabled])
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>()
    for (const item of visible) {
      const key = itemDay(item.start)
      const list = map.get(key) || []
      list.push(item)
      map.set(key, list)
    }
    return map
  }, [visible])

  const counts = useMemo(() => {
    const out: Record<CalendarItemKind, number> = { event: 0, advising: 0, interview: 0 }
    // Count what the chips filter: items in this month, by campus day.
    for (const item of items) if (itemDay(item.start).startsWith(monthKey)) out[item.kind] += 1
    return out
  }, [items, monthKey])

  const [year, month] = monthKey.split("-").map(Number)
  const first = new Date(year, month - 1, 1)
  const lead = (first.getDay() + 6) % 7 // Monday-first grid
  const gridStart = new Date(year, month - 1, 1 - lead)
  const cells = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i))
  const trimmed = cells[35].getMonth() !== month - 1 ? cells.slice(0, 35) : cells

  const href = (key: string) => `${basePath}?month=${key}${extraQuery ? `&${extraQuery}` : ""}`
  const agenda = byDay.get(selected) || []
  const upcoming = visible.filter((item) => new Date(item.start).getTime() >= now).slice(0, 8)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="icon" className="size-9 rounded-full">
            <Link href={href(shiftMonth(monthKey, -1))} aria-label="Previous month">
              <ChevronLeft className="size-4" />
            </Link>
          </Button>
          <h2 className="min-w-[10rem] text-center font-heading text-lg font-semibold">
            {new Date(Date.UTC(year, month - 1, 15)).toLocaleDateString("en-GB", { timeZone: "UTC", month: "long", year: "numeric" })}
          </h2>
          <Button asChild variant="outline" size="icon" className="size-9 rounded-full">
            <Link href={href(shiftMonth(monthKey, 1))} aria-label="Next month">
              <ChevronRight className="size-4" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="rounded-full">
            <Link href={href(todayKey.slice(0, 7))}>Today</Link>
          </Button>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show on calendar">
          {KINDS.map((kind) => {
            const on = enabled.has(kind)
            const Icon = KIND_ICON[kind]
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  setEnabled((prev) => {
                    const next = new Set(prev)
                    if (next.has(kind)) next.delete(kind)
                    else next.add(kind)
                    // Every type can be switched off, including the last one (DEV-30).
                    return next
                  })
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.8125rem] transition-colors",
                  on ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" strokeWidth={1.75} />
                {CALENDAR_KIND_LABEL[kind]}
                <span className="tabular-nums opacity-70">{counts[kind]}</span>
              </button>
            )
          })}
        </div>
      </div>

      {enabled.size === 0 ? (
        <p role="status" className="rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
          All types are hidden. Select at least one type above to see items on the calendar.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="overflow-x-auto">
          <div className="grid min-w-[36rem] grid-cols-7 overflow-hidden rounded-2xl border border-border">
            {WEEKDAYS.map((label) => (
              <div key={label} className="border-b border-border bg-secondary/40 px-2 py-1.5 text-center text-[12px] font-medium text-muted-foreground">
                {label}
              </div>
            ))}
            {trimmed.map((date) => {
              const key = dayKey(date)
              const inMonth = date.getMonth() === month - 1
              const dayItems = byDay.get(key) || []
              const isSelected = key === selected
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelected(key)}
                  aria-label={`${date.toDateString()}, ${dayItems.length} item${dayItems.length === 1 ? "" : "s"}`}
                  aria-pressed={isSelected}
                  className={cn(
                    "flex min-h-[5.5rem] flex-col gap-1 border-b border-r border-border p-1.5 text-left align-top transition-colors [&:nth-child(7n)]:border-r-0",
                    inMonth ? "bg-background" : "bg-secondary/20 text-muted-foreground",
                    isSelected ? "ring-2 ring-inset ring-foreground" : "hover:bg-sj-lav-2"
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-full text-[12px] tabular-nums",
                      key === todayKey && "bg-foreground font-semibold text-background"
                    )}
                  >
                    {date.getDate()}
                  </span>
                  {dayItems.slice(0, 3).map((item) => (
                    <span key={item.id} className={cn("truncate rounded-md border px-1.5 py-0.5 text-[11px] leading-tight", MARKER[item.kind])}>
                      {formatPkTime(item.start)} {item.title}
                    </span>
                  ))}
                  {dayItems.length > 3 ? <span className="text-[11px] text-muted-foreground">+{dayItems.length - 3} more</span> : null}
                </button>
              )
            })}
          </div>
        </div>

        <aside className="space-y-4">
          <section className="space-y-2 rounded-2xl border border-border p-4">
            <h3 className="text-sm font-semibold">
              {new Date(`${selected}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" })}
            </h3>
            {agenda.length ? <AgendaList items={agenda} /> : <p className="text-sm text-muted-foreground">Nothing scheduled.</p>}
          </section>
          <section className="space-y-2 rounded-2xl border border-border p-4">
            <h3 className="text-sm font-semibold">Coming up</h3>
            {upcoming.length ? <AgendaList items={upcoming} showDate /> : <p className="text-sm text-muted-foreground">Nothing upcoming this month.</p>}
          </section>
        </aside>
      </div>
    </div>
  )
}

function AgendaList({ items, showDate = false }: { items: CalendarItem[]; showDate?: boolean }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const Icon = KIND_ICON[item.kind]
        const body = (
          <>
            <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border", MARKER[item.kind])}>
              <Icon className="size-3.5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 space-y-0.5">
              <span className="block truncate text-sm font-medium">{item.title}</span>
              <span className="block text-[12px] text-muted-foreground">
                {showDate
                  ? `${new Date(item.start).toLocaleDateString("en-GB", { timeZone: APP_TIMEZONE, weekday: "short", month: "short", day: "numeric" })} · `
                  : ""}
                {timeLabel(item)}
                {item.subtitle ? ` · ${item.subtitle}` : ""}
                {item.status ? ` · ${humanLabel(item.status)}` : ""}
              </span>
              {item.location && !showDate ? (
                <span className="flex items-center gap-1 truncate text-[12px] text-muted-foreground">
                  <MapPin className="size-3 shrink-0" />
                  {item.location}
                </span>
              ) : null}
            </span>
          </>
        )
        return (
          <li key={item.id}>
            {item.href ? (
              <Link href={item.href} className="-mx-2 flex gap-2.5 rounded-xl px-2 py-1.5 hover:bg-sj-lav-2">
                {body}
              </Link>
            ) : (
              <div className="flex gap-2.5 py-1.5">{body}</div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
