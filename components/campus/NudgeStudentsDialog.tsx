"use client"

import { useState } from "react"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/** One short in-app message to every selected student (POST /api/campus/nudges, which also logs it). */
export function NudgeStudentsDialog({ studentIds, onSent }: { studentIds: string[]; onSent: () => void }) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState("A note from your career center")
  const [message, setMessage] = useState("")
  const count = `${studentIds.length} ${studentIds.length === 1 ? "person" : "people"}`

  const send = async () => {
    setBusy(true)
    const res = await fetch("/api/campus/nudges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), message: message.trim(), segment: "Selected in People", studentIds }),
    }).catch(() => null)
    const body = (await res?.json().catch(() => null)) as { error?: string; sent?: number } | null
    setBusy(false)
    if (!res?.ok) {
      toast({
        variant: "destructive",
        title: "Couldn’t send the nudge",
        description: body?.error || "Check your connection and try again.",
      })
      return
    }
    // The API sends to at most 80 people at a time, so report what it really sent.
    const sent = body?.sent ?? studentIds.length
    toast({
      title: `Nudge sent to ${sent} ${sent === 1 ? "person" : "people"}`,
      description: sent < studentIds.length ? `${studentIds.length - sent} were not included. Select them and send again.` : undefined,
    })
    setMessage("")
    setOpen(false)
    onSent()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="h-11 rounded-full md:h-9">
          Send a nudge
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send a nudge to {count}</DialogTitle>
          <DialogDescription>Each person gets this as a notification in SwypeJobs.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="nudge-title">Title</Label>
            <Input id="nudge-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="nudge-message">Message</Label>
            <Textarea id="nudge-message" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            className="rounded-full"
            loading={busy}
            disabled={!title.trim() || !message.trim()}
            onClick={() => void send()}
          >
            Send nudge
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
