"use client"

import { useEffect, useState } from "react"
import { CalendarCheck } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import { useGoogleCalendarConnectHref } from "@/lib/hooks/use-google-calendar-connect"
import { Button } from "@/components/ui/button"

type Status = { configured: boolean; connected: boolean; email: string | null; error?: string }

/** Lets an advisor connect Google Calendar so students see their real free slots. */
export function AdvisingCalendarConnect() {
  const { toast } = useToast()
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState(false)
  const connectHref = useGoogleCalendarConnectHref("/campus/appointments")

  const load = () =>
    fetch("/api/calendar/google/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: Status | null) => setStatus(body))
      .catch(() => setStatus(null))

  useEffect(() => {
    void load()
  }, [])

  const disconnect = async () => {
    setBusy(true)
    const res = await fetch("/api/calendar/google/disconnect", { method: "POST" })
    setBusy(false)
    if (!res.ok) toast({ variant: "destructive", title: "Couldn’t disconnect" })
    void load()
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted">
          <CalendarCheck className="size-5" strokeWidth={1.75} />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-medium">
            {status?.connected ? `Connected as ${status.email || "your Google account"}` : "Google Calendar not connected"}
          </p>
          <p className="max-w-xl text-[0.8125rem] text-muted-foreground">
            {status?.connected
              ? "Students booking advising only see times you’re free (Mon–Fri, 9am–5pm). Confirmed sessions are added to your calendar with a Meet link and the student is invited."
              : status && !status.configured
                ? "Google Calendar isn’t set up for SwypeJobs yet. Contact SwypeJobs support to turn it on."
                : "Connect your calendar so students can book from your real availability instead of guessing a time."}
          </p>
        </div>
      </div>
      {status?.connected ? (
        <Button type="button" variant="outline" size="sm" className="h-11 rounded-full sm:h-9" loading={busy} onClick={() => void disconnect()}>
          Disconnect
        </Button>
      ) : (
        // Always offered when not connected (DEV-29); the round trip returns to this page.
        <Button asChild size="sm" className="h-11 rounded-full sm:h-9">
          <a href={connectHref}>Connect Google Calendar</a>
        </Button>
      )}
    </div>
  )
}
