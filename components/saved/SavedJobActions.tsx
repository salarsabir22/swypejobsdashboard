"use client"

import { useRouter } from "next/navigation"
import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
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
  const [busy, setBusy] = useState(false)

  const apply = () => {
    if (!isActive) return
    router.push(`/jobs/${jobId}/apply`)
  }

  const unsave = async () => {
    setBusy(true)
    const supabase = createClient()
    const { error } = await supabase.from("job_swipes").delete().eq("id", swipeId).eq("student_id", userId)
    if (error) {
      toast({ variant: "destructive", title: "Could not remove", description: error.message })
      setBusy(false)
      return
    }
    // Discover also remembers swiped jobs in this browser; forget this one so it returns to the feed.
    forgetSwipedJob(userId, jobId)
    toast({ title: "Removed from saved", description: "It's back in Discover if it's still open." })
    setBusy(false)
    router.refresh()
  }

  return (
    <div className="flex items-center gap-2 md:justify-end">
      {unavailable || !isActive ? null : (
        <Button
          type="button"
          size="sm"
          className="rounded-full"
          onClick={apply}
          disabled={busy}
          aria-label={`Apply to ${jobTitle}`}
        >
          Apply
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="rounded-full text-sj-muted hover:text-destructive"
        onClick={() => void unsave()}
        disabled={busy}
        loading={busy}
        loadingText="Removing…"
        aria-label={`Remove ${jobTitle} from saved`}
      >
        Remove
      </Button>
    </div>
  )
}
