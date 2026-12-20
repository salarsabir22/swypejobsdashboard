"use client"

import { useEffect, useState } from "react"
import { Calendar } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { DateTimePicker } from "@/components/ui/date-picker"
import { Label } from "@/components/ui/label"
import { useToast } from "@/lib/hooks/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { StatusBadge } from "@/components/ui/status-badge"
import { APP_TIMEZONE_LABEL, formatPkDateTime, pkLocalToIso, toPkLocal } from "@/lib/datetime"
import { APPOINTMENT_ACTION_LABEL, appointmentState, canRescheduleAppointment } from "@/lib/campus/appointments"

type Row = {
  id: string
  student_name: string
  university: string
  topic: string
  note: string | null
  starts_at: string
  status: string
  advisor_id: string | null
  advisor_name: string | null
}

type Advisor = { id: string; name: string }

const DONE_TITLE: Record<string, string> = {
  confirmed: "Session confirmed",
  completed: "Marked as completed",
  no_show: "Marked as a no-show",
  cancelled: "Session cancelled",
}

export function AppointmentDesk({ canMutate = true }: { canMutate?: boolean }) {
  const [rows, setRows] = useState<Row[]>([])
  const [advisors, setAdvisors] = useState<Advisor[]>([])
  const [me, setMe] = useState("")
  // Advisor picked for a request before it's confirmed (defaults to me).
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [error, setError] = useState("")
  const { toast } = useToast()
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [mountedAt] = useState(() => Date.now())
  const [moving, setMoving] = useState<{ id: string; at: string } | null>(null)

  const load = async () => {
    const res = await fetch("/api/campus/appointments").catch(() => null)
    const body = (await res?.json().catch(() => null)) as
      | { appointments?: Row[]; advisors?: Advisor[]; me?: string; error?: string }
      | null
    setLoading(false)
    if (!res?.ok) {
      setError(body?.error || "Couldn’t load appointments")
      return
    }
    setError("")
    setRows(body?.appointments || [])
    setAdvisors(body?.advisors || [])
    setMe(body?.me || "")
  }

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0)
    return () => clearTimeout(timer)
  }, [])

  const patch = async (payload: { id: string; status?: string; advisorId?: string; startsAt?: string }) => {
    setBusyId(payload.id)
    const res = await fetch("/api/campus/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).catch(() => null)
    const body = (await res?.json().catch(() => null)) as { error?: string; moveCalendarEvent?: boolean } | null
    setBusyId(null)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t update the session", description: body?.error || "Check your connection and try again." })
      return false
    }
    toast({
      title: payload.startsAt ? "Session moved" : payload.status ? DONE_TITLE[payload.status] || "Session updated" : "Advisor changed",
      description: payload.startsAt
        ? `The student has been told.${body?.moveCalendarEvent ? " If it’s on Google Calendar, move it there too." : ""}`
        : payload.status === "confirmed" || payload.status === "cancelled"
          ? "The student has been told."
          : undefined,
    })
    void load()
    return true
  }

  const saveMove = async () => {
    if (!moving) return
    const startsAt = moving.at ? pkLocalToIso(moving.at) : null
    if (!startsAt) {
      toast({ variant: "destructive", title: "Pick a new time" })
      return
    }
    if (await patch({ id: moving.id, startsAt })) setMoving(null)
  }

  return (
    <div className="space-y-3">
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <ul className="space-y-3">
        {rows.map((row) => {
          const state = appointmentState(row.status, row.starts_at)
          return (
          <li key={row.id} className="space-y-2 rounded-2xl border border-border p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-1.5">
                <p className="font-medium">{row.student_name} · {row.topic}</p>
                <p className="text-sm text-muted-foreground">{formatPkDateTime(row.starts_at)}</p>
              </div>
              <StatusBadge value={state.display === "needs_outcome" ? "Needs outcome" : state.display} />
            </div>
            {row.note ? <p className="text-sm text-muted-foreground">{row.note}</p> : null}
            <p className="text-[12px] text-muted-foreground">
              {row.university || "University not set"}
              {row.advisor_name ? ` · Advisor: ${row.advisor_name}` : null}
            </p>
            {canMutate && advisors.length > 1 && (state.display === "requested" || state.display === "confirmed") ? (
              <label className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">{state.display === "requested" ? "Assign to" : "Reassign to"}</span>
                <select
                  className="h-8 rounded-full border border-border bg-background px-3 text-sm"
                  value={state.display === "requested" ? picked[row.id] || me : row.advisor_id || ""}
                  onChange={(e) => {
                    const value = e.target.value
                    if (state.display === "requested") setPicked((prev) => ({ ...prev, [row.id]: value }))
                    else void patch({ id: row.id, advisorId: value })
                  }}
                >
                  {advisors.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.id === me ? `${a.name} (me)` : a.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {canMutate && state.actions.length ? (
              <div className="flex flex-wrap gap-2">
                {state.actions.map((action) => (
                  <Button
                    key={action}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={busyId === row.id}
                    onClick={() =>
                      void patch({
                        id: row.id,
                        status: action,
                        ...(action === "confirmed" && picked[row.id] ? { advisorId: picked[row.id] } : {}),
                      })
                    }
                  >
                    {APPOINTMENT_ACTION_LABEL[action]}
                  </Button>
                ))}
                {canRescheduleAppointment(state.display) && moving?.id !== row.id ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => setMoving({ id: row.id, at: row.starts_at ? toPkLocal(row.starts_at) : "" })}
                  >
                    Change time
                  </Button>
                ) : null}
              </div>
            ) : null}
            {canMutate && moving?.id === row.id ? (
              <div className="space-y-2 rounded-xl border border-border p-3">
                <Label htmlFor={`move-${row.id}`}>New time ({APP_TIMEZONE_LABEL})</Label>
                <DateTimePicker id={`move-${row.id}`} value={moving.at} onChange={(at) => setMoving({ id: row.id, at })} min={toPkLocal(mountedAt)} minuteStep={15} />
                <div className="flex gap-2">
                  <Button type="button" size="sm" loading={busyId === row.id} onClick={() => void saveMove()}>
                    Save new time
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setMoving(null)}>
                    Keep current time
                  </Button>
                </div>
              </div>
            ) : null}
          </li>
          )
        })}
        {loading ? (
          <li role="status" aria-label="Loading advising requests" className="space-y-3">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </li>
        ) : null}
        {!loading && !rows.length && !error ? (
          <li>
            <DashboardEmptyState
              icon={Calendar}
              title="No requests yet"
              description="When a student books advising, the request appears here for you to confirm."
            />
          </li>
        ) : null}
      </ul>
    </div>
  )
}
