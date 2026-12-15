"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FileUp, Hash, ListChecks } from "lucide-react"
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
import { cn } from "@/lib/utils"

type Preview = {
  count: number
  withoutStudentId: number
  sample: { id: string; name: string; studentId: string | null }[]
  unmatched: string[]
  unmatchedCount: number
  summary: string
}

/** Split pasted text or a CSV into candidate IDs/emails, skipping a header row. */
export function parseImportEntries(text: string) {
  const tokens = text
    .split(/[\n\r,;\t]+/)
    .map((token) => token.trim().replace(/^"|"$/g, "").trim())
    .filter(Boolean)
  return tokens.filter((token, index) => !(index === 0 && /^(student[\s_-]*id|id|email|e-mail|roll[\s_-]*no\.?)$/i.test(token)))
}

export function StudentIdGroupDialog({ kind = "students" }: { kind?: "students" | "alumni" }) {
  const { toast } = useToast()
  const router = useRouter()
  const fileInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<"id_pattern" | "list">("id_pattern")
  const [pattern, setPattern] = useState("")
  const [match, setMatch] = useState<"contains" | "starts_with">("contains")
  const [listText, setListText] = useState("")
  const [name, setName] = useState("")
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState<"preview" | "create" | null>(null)

  const entries = parseImportEntries(listText)

  const payload = () =>
    mode === "list" ? { mode, entries, kind } : { mode, pattern: pattern.trim(), match, kind }

  const runPreview = async () => {
    setBusy("preview")
    const res = await fetch("/api/campus/groups/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload(), dryRun: true }),
    })
    const body = (await res.json().catch(() => null)) as (Preview & { error?: string }) | null
    setBusy(null)
    if (!res.ok || !body) {
      toast({ variant: "destructive", title: "Couldn’t search", description: body?.error })
      return
    }
    setPreview(body)
    if (!name.trim()) setName(mode === "id_pattern" ? `Student ID ${pattern.trim()}` : "Imported students")
  }

  const create = async () => {
    setBusy("create")
    const res = await fetch("/api/campus/groups/match", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload(), name: name.trim(), dryRun: false }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string; group?: { memberCount: number }; unmatchedCount?: number } | null
    setBusy(null)
    if (!res.ok) {
      toast({ variant: "destructive", title: "Couldn’t create group", description: body?.error })
      return
    }
    toast({
      title: `Group created · ${body?.group?.memberCount ?? 0} students`,
      description: body?.unmatchedCount ? `${body.unmatchedCount} entries didn’t match a student on this campus.` : undefined,
    })
    setOpen(false)
    setPreview(null)
    setPattern("")
    setListText("")
    setName("")
    router.refresh()
  }

  const readFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      toast({ variant: "destructive", title: "Use a CSV or text file under 2 MB" })
      return
    }
    const text = await file.text()
    setListText(text)
    setPreview(null)
    if (fileInput.current) fileInput.current.value = ""
  }

  const canPreview = mode === "list" ? entries.length > 0 : pattern.trim().length >= 2

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setPreview(null)
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="rounded-full">
          <Hash className="size-3.5" />
          By student ID / import
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a group from student IDs</DialogTitle>
          <DialogDescription>
            Match every student whose ID contains a value (e.g. 2024 for the 2024 intake), or import a list of IDs or emails.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="How to build the group">
          {(
            [
              { id: "id_pattern", label: "Student ID", icon: Hash },
              { id: "list", label: "Import a list", icon: ListChecks },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              onClick={() => {
                setMode(tab.id)
                setPreview(null)
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-sm",
                mode === tab.id ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground"
              )}
            >
              <tab.icon className="size-4" strokeWidth={1.75} />
              {tab.label}
            </button>
          ))}
        </div>

        {mode === "id_pattern" ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="sid-pattern">Student ID includes</Label>
              <Input
                id="sid-pattern"
                value={pattern}
                onChange={(e) => {
                  setPattern(e.target.value)
                  setPreview(null)
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canPreview) {
                    e.preventDefault()
                    void runPreview()
                  }
                }}
                placeholder="2024"
                inputMode="text"
                autoFocus
              />
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              {(
                [
                  { id: "contains", label: "Anywhere in the ID" },
                  { id: "starts_with", label: "At the start of the ID" },
                ] as const
              ).map((row) => (
                <label key={row.id} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="sid-match"
                    className="size-4 accent-[var(--primary)]"
                    checked={match === row.id}
                    onChange={() => {
                      setMatch(row.id)
                      setPreview(null)
                    }}
                  />
                  {row.label}
                </label>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="sid-list">Student IDs or emails</Label>
            <Textarea
              id="sid-list"
              rows={6}
              value={listText}
              onChange={(e) => {
                setListText(e.target.value)
                setPreview(null)
              }}
              placeholder={"20240012\n20240013\nstudent@iobm.edu.pk"}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-muted-foreground">
                {entries.length} entr{entries.length === 1 ? "y" : "ies"} · one per line, or comma separated
              </span>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="sr-only"
                id="sid-file"
                onChange={(e) => void readFile(e.target.files?.[0])}
              />
              <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => fileInput.current?.click()}>
                <FileUp className="size-4" />
                Upload CSV
              </Button>
            </div>
          </div>
        )}

        {preview ? (
          <div className="space-y-3 rounded-2xl border border-border p-3" aria-live="polite">
            <p className="text-sm">
              <span className="font-semibold tabular-nums">{preview.count.toLocaleString()}</span> student
              {preview.count === 1 ? "" : "s"} matched · <span className="text-muted-foreground">{preview.summary}</span>
            </p>
            {preview.sample.length ? (
              <ul className="max-h-40 space-y-0.5 overflow-y-auto text-[0.8125rem]">
                {preview.sample.map((row) => (
                  <li key={row.id} className="flex justify-between gap-2">
                    <span className="truncate">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{row.studentId || "—"}</span>
                  </li>
                ))}
                {preview.count > preview.sample.length ? (
                  <li className="text-muted-foreground">…and {preview.count - preview.sample.length} more</li>
                ) : null}
              </ul>
            ) : null}
            {preview.unmatchedCount ? (
              <details className="text-[0.8125rem]">
                <summary className="cursor-pointer text-muted-foreground">
                  {preview.unmatchedCount} entr{preview.unmatchedCount === 1 ? "y" : "ies"} didn’t match
                </summary>
                <p className="mt-1 break-words text-muted-foreground">{preview.unmatched.join(", ")}</p>
              </details>
            ) : null}
            {mode === "id_pattern" && preview.withoutStudentId ? (
              <p className="text-[12px] text-muted-foreground">
                {preview.withoutStudentId} student{preview.withoutStudentId === 1 ? " has" : "s have"} no student ID on file and can’t be matched.
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="sid-name">Group name</Label>
              <Input id="sid-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
          </div>
        ) : null}

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={!canPreview || busy !== null}
            loading={busy === "preview"}
            onClick={() => void runPreview()}
          >
            {preview ? "Refresh matches" : "Find students"}
          </Button>
          <Button
            type="button"
            className="rounded-full"
            disabled={!preview?.count || !name.trim() || busy !== null}
            loading={busy === "create"}
            onClick={() => void create()}
          >
            Create group{preview?.count ? ` (${preview.count})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
