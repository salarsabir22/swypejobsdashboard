"use client"

import { useEffect, useRef, useState } from "react"
import { Handshake } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { DateTimePicker } from "@/components/ui/date-picker"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader"
import { CareerCenterTabs } from "@/components/student/CareerCenterTabs"
import { StatusBadge } from "@/components/ui/status-badge"
import { APPOINTMENT_TOPICS } from "@/lib/campus/appointments"
import { formatPkDateTime, pkLocalToIso, toPkLocal } from "@/lib/datetime"

type Appointment = {
  id: string
  topic: string
  note: string | null
  starts_at: string
  status: string
}

type Slot = { start: string; end: string; label: string; dayLabel: string; free: number }

/** Picker values are Pakistan wall-clock times (never read them in the device's zone). */
function isFutureLocalDateTime(value: string) {
  const iso = pkLocalToIso(value)
  return Boolean(iso && new Date(iso).getTime() > Date.now())
}

/** CDC advising: weekdays, 9:00 to 16:30 starts, 30-minute sessions (matches the server check). */
const ADVISING_HOURS = [9, 10, 11, 12, 13, 14, 15, 16]
const isWeekend = (day: Date) => day.getDay() === 0 || day.getDay() === 6

export default function AppointmentsPage() {
  const { toast } = useToast()
  const [rows, setRows] = useState<Appointment[]>([])
  const [topic, setTopic] = useState("")
  const [when, setWhen] = useState("")
  const [note, setNote] = useState("")
  const [saving, setSaving] = useState(false)
  const [attemptedSubmit, setAttemptedSubmit] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [campusConnected, setCampusConnected] = useState(true)
  const [careerOffice, setCareerOffice] = useState("Your career office")
  const [loaded, setLoaded] = useState(false)
  const [slots, setSlots] = useState<Slot[]>([])
  const [slotsConnected, setSlotsConnected] = useState(false)
  const [slotsLoaded, setSlotsLoaded] = useState(false)
  const [hours, setHours] = useState("")
  const [slot, setSlot] = useState<string | null>(null)
  const [showManual, setShowManual] = useState(false)
  const submitting = useRef(false)
  // Two hours ahead, as the server requires.
  const minDateTime = toPkLocal(Date.now() + 2 * 3600_000)

  const load = async () => {
    const res = await fetch("/api/appointments")
    const body = (await res.json().catch(() => null)) as {
      appointments?: Appointment[]
      campusConnected?: boolean
      careerOffice?: string
      error?: string
    } | null
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t load appointments", description: body?.error })
      setLoaded(true)
      return
    }
    setRows(body?.appointments || [])
    setCampusConnected(body?.campusConnected !== false)
    if (body?.careerOffice) setCareerOffice(body.careerOffice)
    setLoaded(true)
  }

  const loadSlots = async () => {
    const res = await fetch("/api/appointments/availability")
    const body = (await res.json().catch(() => null)) as { connected?: boolean; slots?: Slot[]; hours?: string } | null
    if (body?.hours) setHours(body.hours)
    setSlotsConnected(body?.connected === true)
    setSlots(body?.slots || [])
    setSlotsLoaded(true)
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void load()
      void loadSlots()
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  const slotsByDay = (() => {
    const map = new Map<string, Slot[]>()
    for (const row of slots) {
      const list = map.get(row.dayLabel) || []
      list.push(row)
      map.set(row.dayLabel, list)
    }
    return [...map.entries()]
  })()
  const useSlots = slotsConnected && slots.length > 0 && !showManual
  const chosenSlot = useSlots ? slots.find((row) => row.start === slot) : undefined

  const book = async () => {
    setAttemptedSubmit(true)
    const chosen = useSlots ? slot : when ? pkLocalToIso(when) : null
    if (submitting.current || !topic || !chosen || (!useSlots && !isFutureLocalDateTime(when))) {
      return
    }

    submitting.current = true
    setSaving(true)
    const controller = new AbortController()
    let timedOut = false
    const timeout = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 15_000)

    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, note: note.trim() || null, starts_at: chosen, from_slot: useSlots }),
        signal: controller.signal,
      })
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) {
        toast({
          variant: "destructive",
          title: "Couldn’t request a slot",
          description: body?.error || "Advising isn’t available on this workspace yet.",
        })
        if (res.status === 409) {
          setSlot(null)
          void loadSlots()
        }
        return
      }

      setRequestSent(true)
      setAttemptedSubmit(false)
      setWhen("")
      setSlot(null)
      setNote("")
      void loadSlots()
      toast({
        title: "Request sent",
        description: `${careerOffice} will confirm the time.`,
      })
      void load()
    } catch (error) {
      toast({
        variant: "destructive",
        title: timedOut ? "Request timed out" : "Couldn’t request a slot",
        description: timedOut
          ? "The request took too long. Please try again."
          : error instanceof Error
            ? error.message
            : "Please check your connection and try again.",
      })
    } finally {
      window.clearTimeout(timeout)
      submitting.current = false
      setSaving(false)
    }
  }

  const topicError = attemptedSubmit && !topic ? "Choose a session type." : ""
  const preferredTimeError = useSlots
    ? attemptedSubmit && !slot
      ? "Pick an open slot."
      : ""
    : attemptedSubmit && !when
      ? "Choose a preferred time."
      : attemptedSubmit && !isFutureLocalDateTime(when)
        ? "Choose a future time."
        : ""

  const cancel = async (id: string) => {
    const res = await fetch("/api/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled" }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    if (!res.ok) toast({ variant: "destructive", title: "Couldn’t cancel", description: body?.error })
    else void load()
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <DashboardPageHeader
        title="Career center"
        description={`Book time with ${careerOffice === "Your career office" ? "your career office" : careerOffice}${hours ? ` · ${hours}` : ""}`}
      />
      <CareerCenterTabs />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
      {loaded && !campusConnected ? (
        <DashboardEmptyState
          icon={Handshake}
          title="Not connected to this career center"
          description={`Advising is unavailable while your partnership with ${careerOffice} is paused. You can still browse and apply to jobs on Discover.`}
          primaryAction={{ href: "/discover", label: "Open Discover" }}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void book()
          }}
          aria-labelledby="book-session-heading"
          className="min-w-0 space-y-4 rounded-2xl border border-sj-line bg-white p-5"
        >
          <h2 id="book-session-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
            Book a session
          </h2>
          <div className={useSlots ? "grid gap-3" : "grid gap-3 sm:grid-cols-2"}>
            <div className="space-y-1.5">
              <Label htmlFor="appt-topic">
                What do you need? <span className="text-destructive" aria-hidden="true">*</span>
              </Label>
              <Select
                value={topic}
                onValueChange={(value) => {
                  setTopic(value)
                  setRequestSent(false)
                }}
              >
                <SelectTrigger
                  id="appt-topic"
                  aria-required="true"
                  aria-invalid={Boolean(topicError)}
                  aria-describedby={topicError ? "appt-topic-error" : undefined}
                >
                  <SelectValue placeholder="Choose a session type" />
                </SelectTrigger>
                <SelectContent>
                  {APPOINTMENT_TOPICS.map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className={useSlots ? "hidden" : "space-y-1.5"}>
              <Label htmlFor="appt-when">
                Preferred time <span className="text-destructive" aria-hidden="true">*</span>
              </Label>
              <DateTimePicker
                id="appt-when"
                value={when}
                onChange={(value) => {
                  setWhen(value)
                  setRequestSent(false)
                }}
                min={minDateTime}
                minuteStep={30}
                hours={ADVISING_HOURS}
                isDayDisabled={isWeekend}
                required
                ariaInvalid={Boolean(preferredTimeError)}
                ariaDescribedBy={preferredTimeError ? "appt-when-error" : hours ? "appt-when-hint" : undefined}
              />
              {hours ? (
                <p id="appt-when-hint" className="text-[0.8125rem] text-muted-foreground">
                  Open {hours}. Each session is 30 minutes.
                </p>
              ) : null}
            </div>
          </div>
          {useSlots ? (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">
                Open slots <span className="text-destructive" aria-hidden="true">*</span>
              </legend>
              <p className="text-[0.8125rem] text-muted-foreground">
                From your advisors’ calendars. Each session is 30 minutes.
              </p>
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                {slotsByDay.map(([day, daySlots]) => (
                  <div key={day} className="space-y-1.5">
                    <p className="text-[0.8125rem] font-semibold text-sj-muted">{day}</p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {daySlots.map((row) => (
                        <button
                          key={row.start}
                          type="button"
                          aria-pressed={slot === row.start}
                          onClick={() => {
                            setSlot(row.start)
                            setRequestSent(false)
                          }}
                          className={
                            slot === row.start
                              ? "min-h-11 rounded-full border border-sj-ink bg-sj-ink px-2 text-sm font-semibold text-white"
                              : "min-h-11 rounded-full border border-sj-line-2 bg-white px-2 text-sm font-medium text-sj-ink hover:border-sj-ink"
                          }
                        >
                          {row.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="inline-flex min-h-11 items-center text-left text-[0.8125rem] font-medium text-sj-ink underline underline-offset-4"
                onClick={() => {
                  setShowManual(true)
                  setSlot(null)
                }}
              >
                None of these work? Request a different time
              </button>
            </fieldset>
          ) : slotsConnected && showManual ? (
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-left text-[0.8125rem] font-medium text-sj-ink underline underline-offset-4"
              onClick={() => setShowManual(false)}
            >
              Back to open slots
            </button>
          ) : slotsLoaded && slotsConnected && !slots.length ? (
            <p className="text-[0.8125rem] text-muted-foreground">No open slots in the next two weeks. Ask for a time instead.</p>
          ) : null}
          {topicError ? <p id="appt-topic-error" className="text-sm text-destructive" role="alert">{topicError}</p> : null}
          {preferredTimeError ? <p id="appt-when-error" className="text-sm text-destructive" role="alert">{preferredTimeError}</p> : null}
          <div className="space-y-1.5">
            <Label htmlFor="appt-note">Anything to share first? (optional)</Label>
            <Textarea
              id="appt-note"
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                setRequestSent(false)
              }}
              placeholder="e.g. I have an interview coming up"
            />
          </div>
          {requestSent ? (
            <p role="status" className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
              Request sent. {careerOffice} will confirm the time.
            </p>
          ) : null}
          <Button type="submit" className="h-11 px-5" disabled={requestSent} loading={saving} loadingText="Sending…">
            {requestSent ? "Request sent" : chosenSlot ? `Request ${chosenSlot.dayLabel}, ${chosenSlot.label}` : "Request session"}
          </Button>
        </form>
      )}

      {loaded && (campusConnected || rows.length > 0) ? (
        <section aria-labelledby="your-sessions-heading" className="min-w-0 rounded-2xl border border-sj-line bg-white p-5">
          <h2 id="your-sessions-heading" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
            Your sessions
          </h2>
          {rows.length ? (
            <ul className="mt-1 divide-y divide-sj-line">
              {rows.map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 py-3.5">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-sj-ink">{row.topic}</p>
                    <p className="text-[0.8125rem] text-sj-muted">{formatPkDateTime(row.starts_at)}</p>
                    {row.note ? <p className="break-words text-[0.8125rem] text-sj-muted">{row.note}</p> : null}
                    <StatusBadge value={row.status} />
                  </div>
                  {row.status === "requested" ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-11 sm:h-8"
                      aria-label={`Cancel ${row.topic}, ${formatPkDateTime(row.starts_at)}`}
                      onClick={() => void cancel(row.id)}
                    >
                      Cancel
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-sj-muted">No sessions yet. Pick what you need and a time, and your career office confirms it.</p>
          )}
        </section>
      ) : null}
      </div>
    </div>
  )
}
