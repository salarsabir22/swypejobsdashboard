"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { formatPkDate } from "@/lib/datetime"
import { InternshipRecordForm, type InternshipRecord } from "@/components/portal/InternshipRecordForm"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { humanLabel } from "@/lib/status-label"
import { StatusBadge } from "@/components/ui/status-badge"

type Row = InternshipRecord & { status: string; kind: string }

function dates(row: Row) {
  if (!row.start_date) return null
  return `${formatPkDate(row.start_date)} to ${row.end_date ? formatPkDate(row.end_date) : "now"}`
}

export function InternshipRecordList({ records }: { records: Row[] }) {
  const { toast } = useToast()
  const router = useRouter()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const remove = async () => {
    if (!deletingId) return
    const res = await fetch(`/api/internships/records/${deletingId}`, { method: "DELETE" }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setDeletingId(null)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t delete the record", description: json?.error || "Check your connection and try again." })
      return
    }
    toast({ title: "Record deleted" })
    router.refresh()
  }

  return (
    <>
      <ul className="divide-y divide-sj-line overflow-hidden rounded-2xl border border-sj-line bg-white">
        {records.map((row) =>
          editingId === row.id ? (
            <li key={row.id} className="p-3">
              <InternshipRecordForm record={row} onDone={() => setEditingId(null)} />
            </li>
          ) : (
            <li
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <p className="text-[0.9375rem] font-semibold text-sj-ink">{row.role_title}</p>
                <p className="text-[0.8125rem] text-sj-muted">
                  {[row.employer_name, humanLabel(row.kind), dates(row)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge value={row.status} />
                {row.status === "self_reported" ? (
                  <>
                    <Button type="button" size="sm" variant="outline" className="rounded-full" onClick={() => setEditingId(row.id)}>
                      Edit
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => setDeletingId(row.id)}>
                      Delete
                    </Button>
                  </>
                ) : null}
              </div>
            </li>
          )
        )}
      </ul>
      <ConfirmDialog
        open={Boolean(deletingId)}
        onOpenChange={(open) => !open && setDeletingId(null)}
        title="Delete this record?"
        description="It is removed from your records and can’t be brought back."
        confirmLabel="Delete record"
        cancelLabel="Keep record"
        destructive
        onConfirm={remove}
      />
    </>
  )
}
