"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { ConfirmAction } from "@/components/admin/ConfirmAction"
import { useToast } from "@/lib/hooks/use-toast"

type State = "active" | "paused" | "closed"

/** Pause / activate / close / delete for the employer's own job. Status updates in place. */
export function JobToggleButton({ jobId, isActive, closed = false }: { jobId: string; isActive: boolean; closed?: boolean }) {
  const [state, setState] = useState<State>(closed ? "closed" : isActive ? "active" : "paused")
  const [loading, setLoading] = useState<string | null>(null)
  const router = useRouter()
  const { toast } = useToast()

  const act = async (action: "pause" | "activate" | "close" | "reopen") => {
    setLoading(action)
    const res = await fetch(`/api/jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    setLoading(null)
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t update the job", description: body.error })
      return
    }
    setState(action === "close" ? "closed" : action === "pause" ? "paused" : "active")
    toast({ title: action === "pause" ? "Job paused" : action === "close" ? "Job closed" : "Job is on again" })
    router.refresh()
  }

  const remove = async () => {
    const res = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" })
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t delete the job", description: body.error })
      return
    }
    toast({ title: "Job deleted" })
    router.push("/jobs")
    router.refresh()
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        Status: <span className="font-medium text-foreground">{state === "active" ? "Active" : state === "paused" ? "Paused" : "Closed"}</span>
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {state === "active" ? (
          <Button variant="outline" className="h-11 rounded-xl" loading={loading === "pause"} loadingText="Pausing…" onClick={() => void act("pause")}>
            Pause listing
          </Button>
        ) : (
          <Button
            variant="gradient"
            className="h-11 rounded-xl"
            loading={loading === "activate" || loading === "reopen"}
            loadingText="Turning on…"
            onClick={() => void act(state === "closed" ? "reopen" : "activate")}
          >
            {state === "closed" ? "Reopen listing" : "Activate listing"}
          </Button>
        )}
        {state !== "closed" ? (
          <ConfirmAction
            variant="outline"
            className="h-11 rounded-xl"
            title="Close this job?"
            description="It stops taking applications and leaves Discover. Your pipeline and chats stay."
            confirmLabel="Close job"
            onConfirm={() => act("close")}
          >
            Close job
          </ConfirmAction>
        ) : null}
        <ConfirmAction
          variant="ghost"
          className="h-11 rounded-xl text-destructive"
          title="Delete this job?"
          description="It disappears for everyone. Applications already received stay in your records. This can’t be undone here."
          confirmLabel="Delete job"
          onConfirm={remove}
        >
          Delete
        </ConfirmAction>
      </div>
    </div>
  )
}
