"use client"

import { useState } from "react"
import { Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

/**
 * Type-and-press-Enter list with suggestion chips, e.g. tools a student has used or tools
 * a job would like. Case-insensitive de-duplication; capped at `max`.
 */
export function TagInput({
  id,
  values,
  onChange,
  suggestions = [],
  max = 20,
  placeholder = "Type and press Enter",
  addLabel = "Add",
}: {
  id?: string
  values: string[]
  onChange: (next: string[]) => void
  suggestions?: readonly string[]
  max?: number
  placeholder?: string
  addLabel?: string
}) {
  const [draft, setDraft] = useState("")
  const has = (value: string) => values.some((v) => v.toLowerCase() === value.toLowerCase())
  const add = (raw: string) => {
    const value = raw.trim().slice(0, 40)
    setDraft("")
    if (!value || has(value) || values.length >= max) return
    onChange([...values, value])
  }
  const open = suggestions.filter((s) => !has(s)).slice(0, 10)

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id={id}
          className="rounded-xl"
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault()
              add(draft)
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="h-10 w-10 shrink-0 rounded-xl"
          onClick={() => add(draft)}
          disabled={!draft.trim() || values.length >= max}
          aria-label={addLabel}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {open.length && values.length < max ? (
        <div className="flex flex-wrap gap-1.5">
          {open.map((s) => (
            <button
              key={s}
              type="button"
              className="rounded-full border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground hover:bg-sj-lav-2 hover:text-sj-ink"
              onClick={() => add(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      ) : null}
      {values.length ? (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs">
              {v}
              <button
                type="button"
                className="rounded-full p-0.5 hover:text-muted-foreground"
                aria-label={`Remove ${v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}
