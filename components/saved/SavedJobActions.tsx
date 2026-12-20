"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Send, Trash2 } from "lucide-react"
import { forgetSwipedJob } from "@/lib/swipe/swipe-memory"

type SavedJobActionsProps = {
  swipeId: string
  jobId: string
  jobTitle: string
  userId: string
  isActive: boolean
  /** The listing is gone: only Remove makes sense. */
  unavailable?: boolean
}

export function SavedJobActions({ swipeId, jobId, jobTitle, userId, isActive, unavailable = false }: SavedJobActionsProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState<"apply" | "unsave" | null>(null)

  const apply = () => {
    if (!isActive) return
    router.push(`/jobs/${jobId}/apply`)
  }

  const unsave = async () => {
    setBusy("unsave")
    const supabase = createClient()
    const { error } = await supabase.from("job_swipes").delete().eq("id", swipeId).eq("student_id", userId)
    if (error) {
      toast({ variant: "destructive", title: "Could not remove", description: error.message })
      setBusy(null)
      return
    }
    // Discover also remembers swiped jobs in this browser; forget this one so it returns to the feed.
    forgetSwipedJob(userId, jobId)
    toast({ title: "Removed from saved", description: "It's back in Discover if it's still open." })
    setBusy(null)
    router.refresh()
  }

  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="rounded-full text-muted-foreground hover:text-destructive"
        onClick={() => void unsave()}
        disabled={busy !== null}
        loading={busy === "unsave"}
        loadingText="Removing…"
        aria-label="Remove from saved"
      >
        <Trash2 className="h-4 w-4" />
        <span className="ml-1.5 hidden sm:inline">Remove</span>
      </Button>
      {unavailable ? null : (
        <>
      <Button asChild variant="outline" size="sm" className="rounded-full">
        <Link href={`/jobs/${jobId}`}>View role</Link>
      </Button>
      <Button
        type="button"
        size="sm"
        className="rounded-full gap-1.5"
        onClick={() => void apply()}
        disabled={!isActive || busy !== null}
        loading={busy === "apply"}
        loadingText="Opening…"
        title={!isActive ? "This listing is closed" : undefined}
      >
        <Send className="h-4 w-4" />
        Apply
      </Button>
        </>
      )}
    </div>
  )
}
