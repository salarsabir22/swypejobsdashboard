"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { DateTimePicker } from "@/components/ui/date-picker"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { APP_TIMEZONE_LABEL, pkLocalToIso, toPkLocal } from "@/lib/datetime"

type EventRowActionsProps = {
  id: string
  title: string
  startsAt: string | null
  endsAt: string | null
  location: string | null
  description: string
  registered: number
  isPast: boolean
}

/** Edit and cancel for one campus event (they could only be created before). */
export function EventRowActions(props: EventRowActionsProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [mode, setMode] = useState<"edit" | "cancel" | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState(props.title)
  const [starts, setStarts] = useState(props.startsAt ? toPkLocal(props.startsAt) : "")
  const [ends, setEnds] = useState(props.endsAt ? toPkLocal(props.endsAt) : "")
  const [location, setLocation] = useState(props.location || "")
  const [description, setDescription] = useState(props.description)
  const [mountedAt] = useState(() => Date.now())

  const open = (next: "edit" | "cancel") => {
    setError(null)
    setTitle(props.title)
    setStarts(props.startsAt ? toPkLocal(props.startsAt) : "")
    setEnds(props.endsAt ? toPkLocal(props.endsAt) : "")
    setLocation(props.location || "")
    setDescription(props.description)
    setMode(next)
  }

  const save = async () => {
    setError(null)
    if (!title.trim()) return setError("Add a title.")
    const startsIso = starts ? pkLocalToIso(starts) : null
    if (!startsIso) return setError("Pick a start time.")
    const endsIso = ends ? pkLocalToIso(ends) : null
    if (endsIso && new Date(endsIso) <= new Date(startsIso)) return setError("End time must be after the start time.")
    setBusy(true)
    const res = await fetch("/api/campus/events", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: props.id, title, starts_at: startsIso, ends_at: endsIso, location, description }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string; notified?: number } | null
    setBusy(false)
    if (!res?.ok) return setError(json?.error || "Couldn’t save the event. Check your connection and try again.")
    setMode(null)
    toast({
      title: "Event updated",
      description: json?.notified ? `${json.notified} registered ${json.notified === 1 ? "student was" : "students were"} told.` : undefined,
    })
    router.refresh()
  }

  const cancelEvent = async () => {
    setError(null)
    setBusy(true)
    const res = await fetch(`/api/campus/events?id=${encodeURIComponent(props.id)}`, { method: "DELETE" }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string; notified?: number } | null
    setBusy(false)
    if (!res?.ok) return setError(json?.error || "Couldn’t cancel the event. Check your connection and try again.")
    setMode(null)
    toast({
      title: props.isPast ? "Event removed" : "Event cancelled",
      description: json?.notified ? `${json.notified} registered ${json.notified === 1 ? "student was" : "students were"} notified.` : undefined,
    })
    router.refresh()
  }

  return (
    <>
      <div className="flex gap-1.5">
        {!props.isPast ? (
          <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => open("edit")}>
            Edit
          </Button>
        ) : null}
        <Button type="button" size="sm" variant="outline" className="rounded-full text-destructive" onClick={() => open("cancel")}>
          {props.isPast ? "Remove" : "Cancel event"}
        </Button>
      </div>

      <Dialog open={mode === "edit"} onOpenChange={(next) => !busy && setMode(next ? "edit" : null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit event</DialogTitle>
            <DialogDescription>
              {props.registered
                ? `${props.registered} registered ${props.registered === 1 ? "student" : "students"} will be told about the change.`
                : "Changes show to students straight away."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`edit-title-${props.id}`}>Title</Label>
              <Input id={`edit-title-${props.id}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`edit-starts-${props.id}`}>Starts ({APP_TIMEZONE_LABEL})</Label>
                <DateTimePicker id={`edit-starts-${props.id}`} value={starts} onChange={setStarts} min={toPkLocal(mountedAt)} minuteStep={15} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`edit-ends-${props.id}`}>Ends (optional)</Label>
                <DateTimePicker id={`edit-ends-${props.id}`} value={ends} onChange={setEnds} min={starts || toPkLocal(mountedAt)} minuteStep={15} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`edit-location-${props.id}`}>Location</Label>
              <Input id={`edit-location-${props.id}`} value={location} onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`edit-description-${props.id}`}>Description</Label>
              <Textarea id={`edit-description-${props.id}`} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMode(null)} disabled={busy}>
              Close
            </Button>
            <Button type="button" onClick={() => void save()} loading={busy}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={mode === "cancel"} onOpenChange={(next) => !busy && setMode(next ? "cancel" : null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{props.isPast ? "Remove this event?" : "Cancel this event?"}</DialogTitle>
            <DialogDescription>
              {props.isPast
                ? `“${props.title}” and its registration list will be removed.`
                : props.registered
                  ? `“${props.title}” will be removed, and its ${props.registered} registered ${props.registered === 1 ? "student gets" : "students get"} a cancellation notice.`
                  : `“${props.title}” will be removed from the calendar.`}
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMode(null)} disabled={busy}>
              Keep event
            </Button>
            <Button type="button" variant="destructive" onClick={() => void cancelEvent()} loading={busy}>
              {props.isPast ? "Remove" : "Cancel event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
