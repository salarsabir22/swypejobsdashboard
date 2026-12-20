"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CircleAlert, CircleCheck } from "lucide-react"
import { useToast } from "@/lib/hooks/use-toast"
import { formatPkDate } from "@/lib/datetime"
import { normalizeExternalUrl } from "@/lib/db-errors"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export type PartnershipRequestRow = {
  employerId: string
  company: string
  industry: string | null
  size: string | null
  /** As the employer typed it; only a real http(s) address becomes a link. */
  website: string | null
  /** SwypeJobs approved the company; null when its profile could not be read. */
  verified: boolean | null
  message: string | null
  requestedAt: string
}

function Check({ ok, children }: { ok: boolean; children: string }) {
  const Icon = ok ? CircleCheck : CircleAlert
  return (
    <li className="flex items-center gap-2 text-sm text-sj-ink-2">
      <Icon className={ok ? "size-4 shrink-0 text-sj-green" : "size-4 shrink-0 text-sj-amber"} aria-hidden />
      {children}
    </li>
  )
}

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
    <ul className="divide-y divide-sj-line">
      {requests.map((row) => {
        const website = normalizeExternalUrl(row.website)
        const facts = [row.industry, row.size ? `${row.size} staff` : null].filter(Boolean).join(" · ")
        return (
          <li key={row.employerId} className="space-y-4 py-5 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <Link
                  href={`/company/${row.employerId}`}
                  className="break-words font-display text-lg font-bold tracking-[-0.02em] text-sj-ink hover:underline"
                >
                  {row.company}
                </Link>
                {facts || website ? (
                  <p className="break-words text-sm text-sj-muted">
                    {facts}
                    {facts && website ? " · " : null}
                    {website ? (
                      <a
                        href={website}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="underline underline-offset-2 hover:text-sj-ink"
                      >
                        {new URL(website).hostname.replace(/^www\./, "")}
                      </a>
                    ) : null}
                  </p>
                ) : null}
                <p className="text-sm text-sj-muted">Asked {formatPkDate(row.requestedAt)}</p>
              </div>
              <Badge variant="warning">Wants to partner</Badge>
            </div>

            {row.message ? (
              <p className="whitespace-pre-line break-words rounded-xl border border-sj-line p-4 text-sm leading-relaxed text-sj-ink-2">
                {row.message}
              </p>
            ) : null}

            <ul className="space-y-2" aria-label={`Checks for ${row.company}`}>
              {row.verified === null ? null : (
                <Check ok={row.verified}>
                  {row.verified ? "Company verified by SwypeJobs" : "Company not verified by SwypeJobs yet"}
                </Check>
              )}
              <Check ok={Boolean(website)}>{website ? "Website on file" : "No website on file"}</Check>
            </ul>

            {canDecide ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  className="h-11 rounded-full sm:h-10"
                  disabled={busy !== null}
                  loading={busy === `${row.employerId}:approve`}
                  onClick={() => void decide(row, "approve")}
                >
                  Approve partnership
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-11 rounded-full text-sj-red sm:h-10"
                  disabled={busy !== null}
                  loading={busy === `${row.employerId}:decline`}
                  onClick={() => void decide(row, "decline")}
                >
                  Decline
                </Button>
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
