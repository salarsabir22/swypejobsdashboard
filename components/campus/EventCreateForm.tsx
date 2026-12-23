"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Search, X } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import { useGoogleCalendarConnectHref } from "@/lib/hooks/use-google-calendar-connect"
import {
  ANNOUNCEMENT_AUDIENCE_GROUPS,
  ANNOUNCEMENT_AUDIENCE_OPTIONS,
  type AnnouncementAudienceGroup,
} from "@/lib/campus/announcement-audience"
import type { EventAudienceTarget, EventFormat } from "@/lib/campus/event-meta"
import type { CampusAttachment } from "@/lib/campus/attachments"
import { AttachmentsEditor } from "@/components/campus/AttachmentsEditor"
import { NotifyChannelsPicker, type NotifyChannels } from "@/components/campus/NotifyChannelsPicker"
import { DateTile } from "@/components/dashboard/DateTile"
import { Button } from "@/components/ui/button"
import { DateTimePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { APP_TIMEZONE_LABEL, formatPkTime, formatPkWeekdayDateTime, pkLocalToIso, toPkLocal } from "@/lib/datetime"

type CalendarStatus = { configured: boolean; connected: boolean; email: string | null }
type GroupOption = { id: string; name: string; kind: string; memberCount: number }
type SearchHit = { id: string; title: string; subtitle?: string | null; kind: "person" | "company" }

/** Red asterisk for required fields (DEV-53). Screen readers get "required" from the field itself. */
function RequiredMark() {
  return (
    <span className="ml-0.5 font-semibold text-destructive" aria-hidden>
      *
    </span>
  )
}

export function EventCreateForm({ university }: { university: string }) {
  const { toast } = useToast()
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [kind, setKind] = useState("workshop")
  const [starts, setStarts] = useState("")
  const [ends, setEnds] = useState("")
  const [format, setFormat] = useState<EventFormat>("onsite")
  const [venue, setVenue] = useState("")
  const [description, setDescription] = useState("")
  const [audiences, setAudiences] = useState<AnnouncementAudienceGroup[]>(["students"])
  const [groups, setGroups] = useState<GroupOption[]>([])
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([])
  const [targets, setTargets] = useState<EventAudienceTarget[]>([])
  const [query, setQuery] = useState("")
  const [hits, setHits] = useState<SearchHit[]>([])
  const [calendar, setCalendar] = useState<CalendarStatus | null>(null)
  const [addToCalendar, setAddToCalendar] = useState(true)
  const connectHref = useGoogleCalendarConnectHref("/campus/events")
  const disconnectCalendar = async () => {
    const res = await fetch("/api/calendar/google/disconnect", { method: "POST" })
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      toast({ variant: "destructive", title: "Couldn’t disconnect Google Calendar", description: body?.error })
      return
    }
    setCalendar((prev) => (prev ? { ...prev, connected: false, email: null } : prev))
    setAddToCalendar(false)
    toast({ title: "Google Calendar disconnected" })
  }
  const [attachments, setAttachments] = useState<CampusAttachment[]>([])
  const [pendingLink, setPendingLink] = useState("")
  const [registrationRequired, setRegistrationRequired] = useState(true)
  const [capacity, setCapacity] = useState("")
  const [closesAt, setClosesAt] = useState("")
  const [channels, setChannels] = useState<NotifyChannels>({ email: false, whatsapp: false })
  const [busy, setBusy] = useState(false)

  const allSelected = audiences.length === ANNOUNCEMENT_AUDIENCE_GROUPS.length

  useEffect(() => {
    let cancelled = false
    void Promise.all([
      fetch("/api/campus/groups").then(async (res) => {
        const body = (await res.json().catch(() => null)) as { groups?: GroupOption[] } | null
        return res.ok ? body?.groups || [] : []
      }),
      fetch("/api/calendar/google/status").then(async (res) => {
        if (!res.ok) return null
        return (await res.json()) as CalendarStatus
      }),
    ]).then(([groupRows, status]) => {
      if (cancelled) return
      setGroups(groupRows)
      if (status) setCalendar(status)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setHits([])
      return
    }
    const timer = setTimeout(() => {
      void fetch(`/api/campus/search?q=${encodeURIComponent(q)}`)
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as {
            students?: Array<{ id: string; title: string; subtitle?: string | null }>
            alumni?: Array<{ id: string; title: string; subtitle?: string | null }>
            employers?: Array<{ id: string; title: string; subtitle?: string | null }>
          } | null
          if (!res.ok || !body) return [] as SearchHit[]
          return [
            ...(body.students || []).map((row) => ({ ...row, kind: "person" as const })),
            ...(body.alumni || []).map((row) => ({ ...row, kind: "person" as const })),
            ...(body.employers || []).map((row) => ({
              id: row.id,
              title: row.title,
              subtitle: row.subtitle,
              kind: "company" as const,
            })),
          ]
        })
        .then(setHits)
        .catch(() => setHits([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [query])

  const selectedGroupSet = useMemo(() => new Set(selectedGroupIds), [selectedGroupIds])

  const toggleAudience = (id: AnnouncementAudienceGroup) => {
    setAudiences((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((g) => g !== id)
        return next.length ? next : prev
      }
      return ANNOUNCEMENT_AUDIENCE_GROUPS.filter((g) => prev.includes(g) || g === id)
    })
  }

  // Picker values are Pakistan wall-clock times; convert with pkLocalToIso, never new Date(value)
  // (9:00 AM picked was saved as 2:00 PM on a device set to UTC).
  const startsIso = pkLocalToIso(starts)
  const endsIso = ends ? pkLocalToIso(ends) : null
  const closesIso = closesAt ? pkLocalToIso(closesAt) : null
  const [mountedAt] = useState(() => Date.now())
  const nowLocal = toPkLocal(mountedAt)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !starts || !startsIso) {
      toast({ variant: "destructive", title: "Add a title and date/time" })
      return
    }
    if (pendingLink.trim()) {
      toast({ variant: "destructive", title: "Add or clear the link", description: "You typed a link but didn’t press Add." })
      document.getElementById("event-attachment-url")?.focus()
      return
    }
    if (format === "onsite" && !venue.trim()) {
      toast({ variant: "destructive", title: "Add a venue for on-site events" })
      return
    }
    if (new Date(startsIso).getTime() < Date.now()) {
      toast({ variant: "destructive", title: "Pick a start time in the future" })
      return
    }
    if (endsIso && new Date(endsIso).getTime() <= new Date(startsIso).getTime()) {
      toast({ variant: "destructive", title: "End time must be after the start time" })
      return
    }
    const seats = capacity.trim() ? Number(capacity) : null
    if (seats !== null && (!Number.isInteger(seats) || seats < 1)) {
      toast({ variant: "destructive", title: "Capacity must be a whole number above 0" })
      return
    }
    if (closesIso && new Date(closesIso).getTime() > new Date(startsIso).getTime()) {
      toast({ variant: "destructive", title: "Registration must close before the event starts" })
      return
    }
    if (!audiences.length && !selectedGroupIds.length && !targets.length) {
      toast({ variant: "destructive", title: "Pick who can see this event" })
      return
    }

    setBusy(true)
    let location = format === "onsite" ? venue.trim() : null
    let meetLink: string | null = null
    let calendarHtmlLink: string | null = null

    if (addToCalendar && calendar?.connected && (format === "virtual" || location)) {
      const calRes = await fetch("/api/calendar/google/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          start: startsIso,
          end: endsIso || undefined,
          description: description.trim() || undefined,
          location: format === "onsite" ? location || undefined : undefined,
          virtual: format === "virtual",
        }),
      })
      const calBody = (await calRes.json().catch(() => null)) as {
        hangoutLink?: string | null
        htmlLink?: string | null
        error?: string
      } | null
      if (!calRes.ok) {
        setBusy(false)
        toast({
          variant: "destructive",
          title: "Could not schedule on Google Calendar",
          description: calBody?.error || "Connect Google Calendar and try again.",
        })
        return
      }
      meetLink = calBody?.hangoutLink || null
      calendarHtmlLink = calBody?.htmlLink || null
      if (format === "virtual") location = meetLink
    }

    const res = await fetch("/api/campus/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        university,
        title: title.trim(),
        kind,
        starts_at: startsIso,
        ends_at: endsIso,
        location,
        description,
        channels,
        meta: {
          format,
          audiences: audiences.length ? audiences : ["students"],
          groupIds: selectedGroupIds,
          targets,
          meetLink,
          calendarHtmlLink,
          attachments,
          registration: {
            required: registrationRequired,
            capacity: seats,
            closesAt: closesIso,
          },
        },
      }),
    })
    const payload = (await res.json().catch(() => null)) as {
      error?: string
      notified?: { recipients: number; email: number; whatsapp: boolean }
    } | null
    setBusy(false)
    if (!res.ok) {
      toast({ variant: "destructive", title: "Could not create event", description: payload?.error })
      return
    }
    setTitle("")
    setStarts("")
    setEnds("")
    setVenue("")
    setAttachments([])
    setCapacity("")
    setClosesAt("")
    setDescription("")
    setAudiences(["students"])
    setSelectedGroupIds([])
    setTargets([])
    setQuery("")
    const reached = payload?.notified?.recipients ?? 0
    toast({
      title: "Event published",
      description: [
        reached ? `Notified ${reached.toLocaleString()} ${reached === 1 ? "person" : "people"}` : null,
        payload?.notified?.email ? "email on its way" : null,
        payload?.notified?.whatsapp ? "WhatsApp on its way" : null,
        meetLink ? "Meet link added" : null,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
    })
    router.refresh()
  }

  const startsIsoPreview = starts ? pkLocalToIso(starts) : null
  const endsIsoPreview = ends ? pkLocalToIso(ends) : null

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
      <h3 className="font-display text-base font-bold text-sj-ink">Event details</h3>
      {/* DEV-53: mark what must be filled before publishing. */}
      <p className="-mt-2 text-xs text-muted-foreground">
        Fields marked <span className="font-semibold text-destructive">*</span> are required.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="event-title">Title<RequiredMark /></Label>
        <Input
          id="event-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          placeholder="Fall career fair, resume clinic…"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="event-kind">Type</Label>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger id="event-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="career_fair">Career fair</SelectItem>
              <SelectItem value="workshop">Workshop</SelectItem>
              <SelectItem value="info_session">Employer info session</SelectItem>
              <SelectItem value="other">Other</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="event-starts">Starts ({APP_TIMEZONE_LABEL})<RequiredMark /></Label>
          <DateTimePicker id="event-starts" value={starts} onChange={setStarts} min={nowLocal} minuteStep={15} required />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="event-ends">
          Ends <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <DateTimePicker id="event-ends" value={ends} onChange={setEnds} min={starts || nowLocal} minuteStep={15} />
      </div>

      <div className="space-y-1.5">
        <Label id="event-where">Where</Label>
        <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="event-where">
          <Button
            type="button"
            variant={format === "virtual" ? "default" : "outline"}
            aria-pressed={format === "virtual"}
            className="h-11 rounded-full sm:h-10"
            onClick={() => setFormat("virtual")}
          >
            Online
          </Button>
          <Button
            type="button"
            variant={format === "onsite" ? "default" : "outline"}
            aria-pressed={format === "onsite"}
            className="h-11 rounded-full sm:h-10"
            onClick={() => setFormat("onsite")}
          >
            In person
          </Button>
        </div>
      </div>

      {format === "onsite" ? (
        <div className="space-y-1.5">
          <Label htmlFor="event-venue">Venue<RequiredMark /></Label>
          <Input
            id="event-venue"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Auditorium, Building A · Room 204"
            required
          />
        </div>
      ) : null}

      {/* DEV-29: the Google Calendar option is offered for in-person events too, not only online. */}
        <div className="space-y-2 rounded-2xl border border-border p-3">
          {calendar?.connected ? (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
                checked={addToCalendar}
                onChange={(e) => setAddToCalendar(e.target.checked)}
              />
              <span>
                {format === "virtual"
                  ? "Schedule on Google Calendar with a Meet link (stays on SwypeJobs)"
                  : "Add this event to your Google Calendar"}
                {calendar.email ? <span className="mt-0.5 block text-muted-foreground">Connected as {calendar.email}</span> : null}
              </span>
            </label>
          ) : null}
          {calendar?.connected ? (
            // DEV-55: a way to switch to another Google account, or remove this one.
            <div className="flex flex-wrap gap-x-4 gap-y-1 pl-6 text-sm">
              <a href={connectHref} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline sm:min-h-0">
                Use a different account
              </a>
              <button
                type="button"
                className="inline-flex min-h-11 cursor-pointer items-center font-medium text-muted-foreground hover:text-foreground hover:underline sm:min-h-0"
                onClick={() => void disconnectCalendar()}
              >
                Disconnect
              </button>
            </div>
          ) : (
            // Always offered when not connected (DEV-29); the round trip returns to this page.
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">
                {calendar && !calendar.configured
                  ? "Google Calendar isn’t configured yet. You can still publish the event and add a link later."
                  : "Connect Google Calendar once to create Meet events without leaving SwypeJobs."}
              </p>
              <Button type="button" variant="outline" className="rounded-full" asChild>
                <a href={connectHref}>Connect Google Calendar</a>
              </Button>
            </div>
          )}
        </div>

      <div className="space-y-1.5">
        <Label htmlFor="event-description">Description</Label>
        <Textarea
          id="event-description"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What to expect, what to bring, dress code…"
        />
      </div>

      <AttachmentsEditor value={attachments} onChange={setAttachments} idPrefix="event" onPendingLinkChange={setPendingLink} />

      <div className="space-y-3 rounded-2xl border border-border p-3">
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-[var(--primary)]"
            checked={registrationRequired}
            onChange={(e) => setRegistrationRequired(e.target.checked)}
          />
          <span>
            <span className="font-medium">Students must register</span>
            <span className="block text-[0.8125rem] text-muted-foreground">
              Students RSVP from Events. You see the registration list here and can export it.
            </span>
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="event-capacity">
              Seats <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="event-capacity"
              type="number"
              min={1}
              inputMode="numeric"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="No limit"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="event-closes">
              Registration closes <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <DateTimePicker id="event-closes" value={closesAt} onChange={setClosesAt} min={nowLocal} max={starts || undefined} minuteStep={15} />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-display text-base font-bold text-sj-ink">Who should see it<RequiredMark /></h3>
        <p className="text-[0.8125rem] text-muted-foreground">Pick an audience. You can also add saved groups, people or companies.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              checked={allSelected}
              onChange={() => setAudiences(allSelected ? ["students"] : [...ANNOUNCEMENT_AUDIENCE_GROUPS])}
            />
            <span>
              <span className="font-medium">Everyone</span>
              <span className="block text-[0.8125rem] text-muted-foreground">Students, alumni, and employers</span>
            </span>
          </label>
          {ANNOUNCEMENT_AUDIENCE_OPTIONS.map((option) => (
            <label key={option.id} className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--primary)]"
                checked={audiences.includes(option.id)}
                onChange={() => toggleAudience(option.id)}
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-[0.8125rem] text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      {groups.length ? (
        <div className="space-y-2">
          <Label>Saved groups</Label>
          <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
            {groups.map((group) => (
              <label key={group.id} className="flex items-start gap-3 rounded-2xl border border-border p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--primary)]"
                  checked={selectedGroupSet.has(group.id)}
                  onChange={() =>
                    setSelectedGroupIds((prev) =>
                      prev.includes(group.id) ? prev.filter((id) => id !== group.id) : [...prev, group.id]
                    )
                  }
                />
                <span>
                  <span className="font-medium">{group.name}</span>
                  <span className="block text-[0.8125rem] text-muted-foreground">
                    {group.kind} · {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="event-entity-search">Specific people or companies</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="event-entity-search"
            className="pl-9"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by full name or company name"
          />
        </div>
        {hits.length ? (
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-border p-2">
            {hits.map((hit) => (
              <li key={`${hit.kind}-${hit.id}`}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-sj-lav-2"
                  onClick={() => {
                    setTargets((prev) =>
                      prev.some((row) => row.id === hit.id)
                        ? prev
                        : [...prev, { id: hit.id, name: hit.title, kind: hit.kind }]
                    )
                    setQuery("")
                    setHits([])
                  }}
                >
                  <span>
                    <span className="font-medium">{hit.title}</span>
                    {hit.subtitle ? <span className="block text-[12px] text-muted-foreground">{hit.subtitle}</span> : null}
                  </span>
                  <span className="text-[12px] text-muted-foreground">{hit.kind === "company" ? "Company" : "Person"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {targets.length ? (
          <div className="flex flex-wrap gap-2">
            {targets.map((target) => (
              <span
                key={target.id}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-3 py-1 text-[0.8125rem]"
              >
                {target.name}
                <button
                  type="button"
                  aria-label={`Remove ${target.name}`}
                  onClick={() => setTargets((prev) => prev.filter((row) => row.id !== target.id))}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <NotifyChannelsPicker value={channels} onChange={setChannels} />

      <section aria-labelledby="event-preview" className="space-y-2">
        <h3 id="event-preview" className="font-display text-base font-bold text-sj-ink">
          Preview
        </h3>
        <div className="flex items-start gap-3 rounded-2xl border border-sj-line bg-white p-4">
          <DateTile value={startsIsoPreview} />
          <div className="min-w-0 space-y-0.5">
            <p className="break-words font-semibold text-sj-ink">{title.trim() || "Your event title"}</p>
            <p className="break-words text-sm text-sj-muted">
              {[
                format === "virtual" ? "Online" : venue.trim() || "Venue to be added",
                startsIsoPreview
                  ? `${formatPkWeekdayDateTime(startsIsoPreview)}${endsIsoPreview ? ` – ${formatPkTime(endsIsoPreview)}` : ""}`
                  : "Date to be added",
              ].join(" · ")}
            </p>
            {description.trim() ? <p className="line-clamp-2 break-words text-sm text-sj-ink-2">{description.trim()}</p> : null}
          </div>
        </div>
      </section>

      <Button type="submit" loading={busy} loadingText="Publishing…" disabled={!title.trim() || !starts} className="h-11 rounded-full sm:h-10">
        Publish event
      </Button>
    </form>
  )
}
