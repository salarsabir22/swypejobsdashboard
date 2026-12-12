"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"

/** End an announcement now (hides it from students) or delete it (QA FEAT-7). */
export function AnnouncementRowActions({ id, title, expired }: { id: string; title: string; expired: boolean }) {
  const { toast } = useToast()
  const router = useRouter()
  const [confirm, setConfirm] = useState<"end" | "delete" | null>(null)

  const run = async (kind: "end" | "delete") => {
    const res = await fetch("/api/campus/announcements", {
      method: kind === "end" ? "PATCH" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(kind === "end" ? { id, endNow: true } : { id }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    setConfirm(null)
    if (!res.ok) {
      toast({ variant: "destructive", title: kind === "end" ? "Couldn’t end it" : "Couldn’t delete", description: body?.error })
      return
    }
    toast({ title: kind === "end" ? "Hidden from students" : "Announcement deleted" })
    router.refresh()
  }

  return (
    <div className="flex gap-1">
      {!expired ? (
        <Button type="button" size="sm" variant="ghost" className="h-8 rounded-full px-2.5 text-xs" onClick={() => setConfirm("end")}>
          End now
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8 rounded-full px-2.5 text-xs text-destructive hover:text-destructive"
        onClick={() => setConfirm("delete")}
      >
        Delete
      </Button>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === "end" ? `End “${title}”?` : `Delete “${title}”?`}
        description={
          confirm === "end"
            ? "Students and employers stop seeing it right away. It stays in this list for your records."
            : "It disappears for everyone, along with its acknowledgements. This can’t be undone."
        }
        confirmLabel={confirm === "end" ? "End now" : "Delete"}
        destructive={confirm === "delete"}
        onConfirm={() => (confirm ? run(confirm) : undefined)}
      />
    </div>
  )
}
