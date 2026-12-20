"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

/** Fix a typo or update a published notice. Attachments and audience stay as they are. */
export function AnnouncementEditButton({ id, title, text }: { id: string; title: string; text: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState(title)
  const [draftText, setDraftText] = useState(text)

  const start = () => {
    setDraftTitle(title)
    setDraftText(text)
    setError(null)
    setOpen(true)
  }

  const save = async () => {
    if (!draftTitle.trim()) return setError("Add a title.")
    if (!draftText.trim()) return setError("Write the announcement.")
    setBusy(true)
    setError(null)
    const res = await fetch("/api/campus/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, title: draftTitle, text: draftText }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setBusy(false)
    if (!res?.ok) return setError(json?.error || "Couldn’t save. Check your connection and try again.")
    setOpen(false)
    toast({ title: "Notice updated" })
    router.refresh()
  }

  return (
    <>
      <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full px-2.5 text-xs" onClick={start}>
        Edit
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit notice</DialogTitle>
            <DialogDescription>People who already acknowledged it stay acknowledged.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor={`notice-title-${id}`}>Title</Label>
              <Input id={`notice-title-${id}`} value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} maxLength={200} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`notice-text-${id}`}>Message</Label>
              <Textarea id={`notice-text-${id}`} value={draftText} onChange={(e) => setDraftText(e.target.value)} rows={6} />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
              Close
            </Button>
            <Button type="button" onClick={() => void save()} loading={busy}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
