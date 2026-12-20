"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { internshipRecordError, internshipRecordFields, type InternshipRecordFields } from "@/lib/profile/internship-record"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export type InternshipRecord = InternshipRecordFields & { id: string }

/** Log a new record, or edit one when `record` is given. */
export function InternshipRecordForm({ record, onDone }: { record?: InternshipRecord; onDone?: () => void }) {
  const { toast } = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [employer, setEmployer] = useState(record?.employer_name || "")
  const [role, setRole] = useState(record?.role_title || "")
  const [start, setStart] = useState(record?.start_date?.slice(0, 10) || "")
  const [end, setEnd] = useState(record?.end_date?.slice(0, 10) || "")
  const [objectives, setObjectives] = useState(record?.learning_objectives || "")
  const id = record?.id || "new"

  const write = async (fields: InternshipRecordFields): Promise<string | null> => {
    if (record) {
      const res = await fetch(`/api/internships/records/${record.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      }).catch(() => null)
      const json = (await res?.json().catch(() => null)) as { error?: string } | null
      return res?.ok ? null : json?.error || "Couldn’t save the record. Check your connection and try again."
    }
    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return "Sign in again to save this record."
    const { error: insertError } = await supabase
      .from("experiential_records")
      .insert({ student_id: user.id, kind: "internship", status: "self_reported", ...fields })
    return insertError ? "Couldn’t save the record. Try again in a minute." : null
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const fields = internshipRecordFields({
      employer_name: employer,
      role_title: role,
      start_date: start,
      end_date: end,
      learning_objectives: objectives,
    })
    const problem = internshipRecordError(fields)
    setError(problem)
    if (problem) return
    setBusy(true)
    const failure = await write(fields)
    setBusy(false)
    if (failure) return setError(failure)
    if (!record) {
      setEmployer("")
      setRole("")
      setStart("")
      setEnd("")
      setObjectives("")
    }
    toast({ title: record ? "Record updated" : "Logged for career-office review" })
    router.refresh()
    onDone?.()
  }

  return (
    <form onSubmit={save} noValidate className="space-y-3 rounded-2xl border border-border p-4">
      <p className="text-sm font-medium">{record ? "Edit record" : "Log an internship or experiential role"}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`intern-employer-${id}`}>Employer</Label>
          <Input id={`intern-employer-${id}`} value={employer} onChange={(e) => setEmployer(e.target.value)} maxLength={200} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`intern-role-${id}`}>Role</Label>
          <Input id={`intern-role-${id}`} value={role} onChange={(e) => setRole(e.target.value)} maxLength={200} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`intern-start-${id}`}>Start (optional)</Label>
          <DatePicker id={`intern-start-${id}`} value={start} onChange={setStart} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`intern-end-${id}`}>End (optional)</Label>
          <DatePicker id={`intern-end-${id}`} value={end} onChange={setEnd} min={start || undefined} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`intern-goals-${id}`}>Learning objectives (optional)</Label>
        <Textarea id={`intern-goals-${id}`} rows={3} value={objectives} onChange={(e) => setObjectives(e.target.value)} maxLength={4000} />
      </div>
      {error ? (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" className="rounded-full" loading={busy} loadingText="Saving…">
          {record ? "Save changes" : "Save record"}
        </Button>
        {onDone ? (
          <Button type="button" variant="ghost" className="rounded-full" disabled={busy} onClick={onDone}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  )
}
