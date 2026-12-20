"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { formatPkDate } from "@/lib/datetime"
import { Button } from "@/components/ui/button"

export type PartnershipRequestRow = { employerId: string; company: string; message: string | null; requestedAt: string }

/** Employers waiting for this campus to accept or decline them as a partner. */
export function PartnershipRequests({ requests, canDecide }: { requests: PartnershipRequestRow[]; canDecide: boolean }) {
  const { toast } = useToast()
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)

  const decide = async (row: PartnershipRequestRow, action: "approve" | "decline") => {
    setBusy(`${row.employerId}:${action}`)
    const res = await fetch("/api/campus/employers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, employerId: row.employerId }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setBusy(null)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t save your decision", description: json?.error || "Check your connection and try again." })
      return
    }
    toast({ title: action === "approve" ? `${row.company} is now a partner` : `${row.company} declined`, description: "They’ve been told." })
    router.refresh()
  }

  return (
    <ul className="space-y-2">
      {requests.map((row) => (
        <li key={row.employerId} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3">
          <div className="min-w-0">
            <Link href={`/company/${row.employerId}`} className="font-medium hover:underline">
              {row.company}
            </Link>
            <p className="text-sm text-muted-foreground">
              Asked {formatPkDate(row.requestedAt)}
              {row.message ? ` · ${row.message}` : ""}
            </p>
          </div>
          {canDecide ? (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                className="rounded-full"
                disabled={busy !== null}
                loading={busy === `${row.employerId}:approve`}
                onClick={() => void decide(row, "approve")}
              >
                Accept
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={busy !== null}
                loading={busy === `${row.employerId}:decline`}
                onClick={() => void decide(row, "decline")}
              >
                Decline
              </Button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
