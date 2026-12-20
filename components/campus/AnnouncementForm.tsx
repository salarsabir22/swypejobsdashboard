"use client"

import { useState } from "react"
import { formatPkDateTime } from "@/lib/datetime"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import {
  ANNOUNCEMENT_AUDIENCE_GROUPS,
  ANNOUNCEMENT_AUDIENCE_OPTIONS,
  type AnnouncementAudienceGroup,
} from "@/lib/campus/announcement-audience"
import type { CampusAttachment } from "@/lib/campus/attachments"
import { AttachmentsEditor } from "@/components/campus/AttachmentsEditor"
import { NotifyChannelsPicker, type NotifyChannels } from "@/components/campus/NotifyChannelsPicker"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export function AnnouncementForm({ university }: { university: string }) {
  const { toast } = useToast()
  const router = useRouter()
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [groups, setGroups] = useState<AnnouncementAudienceGroup[]>(["students"])
  const [requiresAck, setRequiresAck] = useState(false)
  const [attachments, setAttachments] = useState<CampusAttachment[]>([])
  const [pendingLink, setPendingLink] = useState("")
  const [channels, setChannels] = useState<NotifyChannels>({ email: false, whatsapp: false })
  const [busy, setBusy] = useState(false)
  const [expiresOn, setExpiresOn] = useState("")
  const [publishOn, setPublishOn] = useState("")
  const [publishTime, setPublishTime] = useState("09:00")
  const [errors, setErrors] = useState<{ title?: string; body?: string; expiresOn?: string; publishOn?: string }>({})

  const allSelected = groups.length === ANNOUNCEMENT_AUDIENCE_GROUPS.length

  const toggleGroup = (id: AnnouncementAudienceGroup) => {
    setGroups((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((g) => g !== id)
        return next.length ? next : prev
      }
      return ANNOUNCEMENT_AUDIENCE_GROUPS.filter((g) => prev.includes(g) || g === id)
    })
  }

  const toggleEveryone = () => {
    setGroups(allSelected ? ["students"] : [...ANNOUNCEMENT_AUDIENCE_GROUPS])
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    // Inline errors instead of a silent no-op on empty submit (QA UX-8).
    const nextErrors: typeof errors = {}
    if (!title.trim()) nextErrors.title = "Add a title."
    if (!body.trim()) nextErrors.body = "Write the announcement."
    if (expiresOn && new Date(`${expiresOn}T23:59:59+05:00`).getTime() < Date.now()) nextErrors.expiresOn = "Pick today or a later date."
    const publishAtMs = publishOn ? new Date(`${publishOn}T${publishTime || "09:00"}:00+05:00`).getTime() : null
    if (publishAtMs !== null && !(publishAtMs > Date.now())) nextErrors.publishOn = "Pick a time later than now."
    else if (publishAtMs !== null && expiresOn && new Date(`${expiresOn}T23:59:59+05:00`).getTime() <= publishAtMs)
      nextErrors.expiresOn = "End date must be after the publish time."
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      document.getElementById(`announcement-${Object.keys(nextErrors)[0]}`)?.focus()
      return
    }
    if (groups.length === 0) {
      toast({ variant: "destructive", title: "Pick an audience", description: "Select at least one group." })
      return
    }
    // A link typed but not added used to vanish on publish without a word.
    if (pendingLink.trim()) {
      toast({ variant: "destructive", title: "Add or clear the link", description: "You typed a link but didn’t press Add." })
      document.getElementById("announcement-attachment-url")?.focus()
      return
    }
    setBusy(true)
    const res = await fetch("/api/campus/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        university,
        title: title.trim(),
        body: body.trim(),
        audience: groups,
        requiresAck,
        attachments,
        channels,
        // End of the chosen day in Pakistan time.
        expiresAt: expiresOn ? new Date(`${expiresOn}T23:59:59+05:00`).toISOString() : null,
        // Chosen date and time in Pakistan time; empty means publish now.
        publishAt: publishAtMs !== null ? new Date(publishAtMs).toISOString() : null,
      }),
    })
    const payload = (await res.json().catch(() => null)) as {
      error?: string
      scheduled?: string
      notified?: { recipients: number; email: number; whatsapp: boolean }
    } | null
    setBusy(false)
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t publish", description: payload?.error })
      return
    }
    setTitle("")
    setBody("")
    setGroups(["students"])
    setRequiresAck(false)
    setAttachments([])
    setExpiresOn("")
    setPublishOn("")
    if (payload?.scheduled) {
      toast({
        title: "Scheduled",
        description: `Goes live ${formatPkDateTime(payload.scheduled)}. Notifications send then.`,
      })
      router.refresh()
      return
    }
    const reached = payload?.notified?.recipients ?? 0
    toast({
      title: "Published",
      description: [
        reached ? `Notified ${reached.toLocaleString()} ${reached === 1 ? "person" : "people"}` : null,
        payload?.notified?.email ? "email on its way" : null,
        payload?.notified?.whatsapp ? "WhatsApp on its way" : null,
      ]
        .filter(Boolean)
        .join(" · ") || undefined,
    })
    router.refresh()
  }

  return (
    <form onSubmit={save} noValidate className="space-y-3">
      <Label htmlFor="announcement-title">Title</Label>
      <Input
        id="announcement-title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        aria-invalid={Boolean(errors.title) || undefined}
        aria-describedby={errors.title ? "announcement-title-error" : undefined}
      />
      {errors.title ? <p id="announcement-title-error" className="text-sm text-destructive">{errors.title}</p> : null}
      <Label htmlFor="announcement-body">Body</Label>
      <Textarea
        id="announcement-body"
        rows={4}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        aria-invalid={Boolean(errors.body) || undefined}
        aria-describedby={errors.body ? "announcement-body-error" : undefined}
      />
      {errors.body ? <p id="announcement-body-error" className="text-sm text-destructive">{errors.body}</p> : null}
      <div className="space-y-1.5">
        <Label htmlFor="announcement-publishOn">Publish later (optional)</Label>
        <div className="flex flex-wrap gap-2">
          <Input
            id="announcement-publishOn"
            type="date"
            className="max-w-[12rem]"
            value={publishOn}
            onChange={(e) => setPublishOn(e.target.value)}
            aria-invalid={Boolean(errors.publishOn) || undefined}
            aria-describedby="announcement-publishOn-hint"
          />
          <Input
            aria-label="Publish time (Pakistan time)"
            type="time"
            className="max-w-[9rem]"
            value={publishTime}
            onChange={(e) => setPublishTime(e.target.value)}
            disabled={!publishOn}
          />
        </div>
        <p id="announcement-publishOn-hint" className={errors.publishOn ? "text-sm text-destructive" : "text-[0.8125rem] text-muted-foreground"}>
          {errors.publishOn || "Pakistan time. Students see it, and get notified, from then. Leave blank to publish now."}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement-expiresOn">Hide from students after (optional)</Label>
        <Input
          id="announcement-expiresOn"
          type="date"
          className="max-w-[12rem]"
          value={expiresOn}
          onChange={(e) => setExpiresOn(e.target.value)}
          aria-invalid={Boolean(errors.expiresOn) || undefined}
          aria-describedby="announcement-expiresOn-hint"
        />
        <p id="announcement-expiresOn-hint" className={errors.expiresOn ? "text-sm text-destructive" : "text-[0.8125rem] text-muted-foreground"}>
          {errors.expiresOn || "Use for time-bound notices like maintenance windows or deadlines."}
        </p>
      </div>
      <div className="space-y-2">
        <Label>Audience</Label>
        <p className="text-[0.8125rem] text-muted-foreground">Select one or more groups. Students + alumni won’t notify employers.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              checked={allSelected}
              onChange={toggleEveryone}
            />
            <span>
              <span className="font-medium">Everyone</span>
              <span className="block text-[0.8125rem] text-muted-foreground">Students, alumni, and employers</span>
            </span>
          </label>
          {ANNOUNCEMENT_AUDIENCE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-sm"
            >
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--primary)]"
                checked={groups.includes(option.id)}
                onChange={() => toggleGroup(option.id)}
              />
              <span>
                <span className="font-medium">{option.label}</span>
                <span className="block text-[0.8125rem] text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <AttachmentsEditor value={attachments} onChange={setAttachments} idPrefix="announcement" onPendingLinkChange={setPendingLink} />
      <NotifyChannelsPicker value={channels} onChange={setChannels} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={requiresAck} onChange={(e) => setRequiresAck(e.target.checked)} />
        Require acknowledgement
      </label>
      <Button type="submit" className="rounded-full" loading={busy}>
        {publishOn ? "Schedule" : "Publish"}
      </Button>
    </form>
  )
}
