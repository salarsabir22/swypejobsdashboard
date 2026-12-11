"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"

export function EventRsvpButton({
  eventId,
  going,
  canRegister = true,
  closedLabel,
}: {
  eventId: string
  going: boolean
  /** False when the event is full or registration has closed (students already going can still cancel). */
  canRegister?: boolean
  closedLabel?: string
}) {
  const { toast } = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [isGoing, setIsGoing] = useState(going)

  const toggle = async () => {
    setBusy(true)
    const res = await fetch("/api/events/rsvp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, going: !isGoing }),
    })
    const body = (await res.json().catch(() => null)) as { going?: boolean; error?: string } | null
    setBusy(false)
    if (!res.ok) {
      toast({ variant: "destructive", title: isGoing ? "Couldn’t cancel" : "Couldn’t register", description: body?.error })
      router.refresh()
      return
    }
    setIsGoing(body?.going === true)
    toast({ title: body?.going ? "You’re registered" : "Registration cancelled" })
    router.refresh()
  }

  if (!isGoing && !canRegister) {
    return (
      <Button type="button" size="sm" variant="outline" className="rounded-full" disabled>
        {closedLabel || "Registration closed"}
      </Button>
    )
  }

  return (
    <Button
      type="button"
      size="sm"
      variant={isGoing ? "secondary" : "default"}
      className="rounded-full"
      loading={busy}
      onClick={() => void toggle()}
      aria-label={isGoing ? "Cancel registration" : "Register for this event"}
    >
      {isGoing ? "Registered · Cancel" : "Register"}
    </Button>
  )
}
