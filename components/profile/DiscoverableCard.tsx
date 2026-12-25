"use client"

import { useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/lib/hooks/use-toast"
import { cn } from "@/lib/utils"

const NOTE_MAX = 120

/** Student setting: let verified employers find me in Find people. Off by default. */
export function DiscoverableCard({
  userId,
  initialOn,
  initialNote,
  available,
}: {
  userId: string
  initialOn: boolean
  initialNote: string
  /** False until the database update adding the setting is applied. */
  available: boolean
}) {
  const { toast } = useToast()
  const [on, setOn] = useState(initialOn)
  const [note, setNote] = useState(initialNote)
  const [savedNote, setSavedNote] = useState(initialNote)
  const [busy, setBusy] = useState(false)

  const save = async (next: { on: boolean; note: string }) => {
    setBusy(true)
    const { error } = await createClient()
      .from("student_profiles")
      .update({ discoverable: next.on, discoverable_note: next.note.trim() || null })
      .eq("id", userId)
    setBusy(false)
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t save this setting", description: "Try again in a moment." })
      return false
    }
    return true
  }

  const toggle = async () => {
    const next = !on
    setOn(next)
    if (!(await save({ on: next, note }))) setOn(!next)
    else
      toast({
        title: next ? "Employers can now find you" : "You're hidden from Find people",
        description: next
          ? "Verified employers can see your profile and invite you to apply."
          : "Employers can still see you when you apply to their jobs.",
      })
  }

  const saveNote = async () => {
    if (await save({ on, note })) {
      setSavedNote(note)
      toast({ title: "Saved" })
    }
  }

  return (
    <section id="visibility" className="rounded-2xl border border-sj-line bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              on ? "bg-sj-lav text-sj-violet-deep" : "border border-sj-line text-sj-muted"
            )}
          >
            {on ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </span>
          <div>
            <h2 className="font-display text-lg font-bold text-sj-ink">Let employers find me</h2>
            <p className="mt-0.5 text-sm text-sj-muted">
              Verified employers can see your name, degree, school, skills and the line below, and invite you to apply.
              {/* Said "Off by default" even while it was on. */}
              {" "}
              {on ? "On: employers can find you." : "Off: only employers you apply to can see you."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Let employers find me"
          disabled={busy || !available}
          onClick={() => void toggle()}
          className={cn(
            "relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sj-violet focus-visible:ring-offset-2 disabled:opacity-50",
            on ? "bg-sj-violet" : "bg-sj-line-2"
          )}
        >
          <span
            className={cn(
              "inline-block h-5 w-5 rounded-full bg-white keep-white shadow transition-transform",
              on ? "translate-x-[22px]" : "translate-x-0.5"
            )}
          />
        </button>
      </div>

      {!available ? (
        <p className="mt-3 text-sm text-sj-muted">This setting will be available soon.</p>
      ) : on ? (
        <div className="mt-4 space-y-1.5">
          <Label htmlFor="discoverable-note">What are you open to?</Label>
          <div className="flex gap-2">
            <Input
              id="discoverable-note"
              value={note}
              maxLength={NOTE_MAX}
              placeholder="e.g. Open to analyst roles in Karachi"
              onChange={(e) => setNote(e.target.value)}
            />
            <Button type="button" variant="outline" disabled={busy || note === savedNote} onClick={() => void saveNote()}>
              Save
            </Button>
          </div>
          <p className="text-xs text-sj-muted">
            {note.length}/{NOTE_MAX}. Shown on your card in Find people.
          </p>
        </div>
      ) : null}
    </section>
  )
}
