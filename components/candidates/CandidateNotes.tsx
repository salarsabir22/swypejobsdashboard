"use client"

import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/lib/hooks/use-toast"
import { friendlyDbError } from "@/lib/db-errors"

/** The same private note shown in the pipeline list. */
export function CandidateNotes({ matchId, initial }: { matchId: string; initial: string }) {
  const { toast } = useToast()
  const [saved, setSaved] = useState(initial)
  const [value, setValue] = useState(initial)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    const { error } = await createClient().from("matches").update({ recruiter_notes: value }).eq("id", matchId)
    setBusy(false)
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t save the note", description: friendlyDbError(error, "save the note") })
      return
    }
    setSaved(value)
    toast({ title: "Note saved" })
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div>
          <h2 id="candidate-notes" className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">
            Private notes
          </h2>
          <p className="text-[0.8125rem] text-sj-muted">Only you see these.</p>
        </div>
        <Textarea
          rows={3}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Add a private note"
          aria-labelledby="candidate-notes"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          disabled={value === saved}
          loading={busy}
          loadingText="Saving…"
          onClick={() => void save()}
        >
          Save note
        </Button>
      </CardContent>
    </Card>
  )
}
