"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { isIobmCampusEmail } from "@/lib/sso/iobm"
import { formatPkDateTime } from "@/lib/datetime"

type Identity = {
  id: string
  user_id: string
  provider: string
  subject: string
  email: string | null
  status: string
  affiliation: string | null
}

type Conflict = {
  id: string
  user_id: string
  email: string | null
  existing_role: string | null
  requested_portal: string | null
  requested_role: string | null
  status: string
  provider?: string | null
  subject?: string | null
  created_at?: string | null
}

type Pending = {
  title: string
  description: string
  lines?: string[]
  confirmLabel: string
  destructive?: boolean
  needsReason?: boolean
  body: Record<string, unknown>
}

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/campus/sso", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: string }
  if (!res.ok) throw new Error(data.error || "Could not update SSO.")
  return data
}

/**
 * Personal addresses were shown in full with the Google account ID. Campus addresses stay
 * readable (staff need them); anything else is masked, and raw sign-in IDs are hidden.
 */
function shownEmail(email: string | null | undefined) {
  if (!email) return "Account without an email"
  if (isIobmCampusEmail(email)) return email
  const [local, domain] = email.split("@")
  return `${local.slice(0, 1)}${"•".repeat(Math.max(2, Math.min(6, local.length - 1)))}@${domain || ""}`
}

function providerLabel(provider: string | null | undefined) {
  const p = (provider || "").toLowerCase()
  if (p.includes("google")) return "Google"
  if (p.includes("saml")) return "Campus SSO (SAML)"
  if (p.includes("oidc")) return "Campus SSO (OIDC)"
  if (p.includes("email") || p.includes("password")) return "Email and password"
  return provider || "Unknown"
}

export function SsoDesk({
  identities,
  conflicts,
  missingTable,
}: {
  identities: Identity[]
  conflicts: Conflict[]
  missingTable: boolean
}) {
  const { toast } = useToast()
  const router = useRouter()
  const [roster, setRoster] = useState("")
  const [strict, setStrict] = useState(false)
  const [keepUserId, setKeepUserId] = useState("")
  const [absorbUserId, setAbsorbUserId] = useState("")
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  const [reason, setReason] = useState("")

  const run = async (body: Record<string, unknown>) => {
    setBusy(true)
    try {
      await post(body)
      toast({ title: "SSO updated" })
      setPending(null)
      setReason("")
      router.refresh()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Could not update SSO" })
    } finally {
      setBusy(false)
    }
  }

  const rosterEntries = () =>
    roster
      .split(/\n+/)
      .map((line) => line.split(",").map((part) => part.trim()))
      .filter((parts) => parts[0])
      .map(([email, subject, affiliation]) => ({
        email,
        subject: subject || undefined,
        affiliation: (affiliation || "student") as "student" | "alumni" | "faculty" | "departed",
      }))

  const askMerge = async () => {
    setBusy(true)
    try {
      const data = (await post({ action: "merge_preview", keepUserId: keepUserId.trim(), absorbUserId: absorbUserId.trim() })) as {
        keepUserId: string
        absorbUserId: string
        keep: { email: string | null; name: string | null; role: string | null }
        absorb: { email: string | null; name: string | null; role: string | null }
      }
      const label = (row: typeof data.keep) => [row.name, row.email, row.role].filter(Boolean).join(" · ")
      setPending({
        title: "Merge these accounts?",
        description: "The second account is banned and its campus sign-in moves to the first. This cannot be undone from the console.",
        lines: [`Keep: ${label(data.keep)}`, `Disable: ${label(data.absorb)}`],
        confirmLabel: "Merge accounts",
        destructive: true,
        // The server resolved the emails to accounts; merge exactly the pair shown.
        body: { action: "merge", keepUserId: data.keepUserId, absorbUserId: data.absorbUserId },
      })
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Could not preview merge" })
    } finally {
      setBusy(false)
    }
  }

  const askRoster = async () => {
    const entries = rosterEntries()
    if (!strict) {
      setPending({
        title: "Sync this roster?",
        description: `${entries.length} ${entries.length === 1 ? "person" : "people"} will be updated. Nobody outside the list is touched.`,
        confirmLabel: "Sync roster",
        body: { action: "roster", entries, strict: false },
      })
      return
    }
    setBusy(true)
    try {
      const data = (await post({ action: "roster_preview", entries })) as { count: number; sample: string[] }
      setPending({
        title: `Deprovision ${data.count} ${data.count === 1 ? "account" : "accounts"}?`,
        description: `${entries.length} listed people are updated, and everyone on IoBM SSO who is not in the list loses access.`,
        lines: data.sample.length ? [...data.sample, ...(data.count > data.sample.length ? [`…and ${data.count - data.sample.length} more`] : [])] : undefined,
        confirmLabel: data.count ? `Deprovision ${data.count}` : "Sync roster",
        destructive: data.count > 0,
        body: { action: "roster", entries, strict: true },
      })
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Could not preview roster" })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      {missingTable ? (
        <p className="text-sm text-muted-foreground">
          Run <code>supabase/migrations/20261103_sso_identity.sql</code> in the Supabase SQL editor to store NameID/sub
          mappings, then refresh.
        </p>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Access requests</h3>
        {!conflicts.length ? (
          <p className="text-sm text-muted-foreground">Nobody is waiting for a role change.</p>
        ) : (
          <ul className="space-y-3">
            {conflicts.map((row) => (
              <li key={row.id} className="space-y-2 rounded-2xl border border-border p-4">
                <p className="text-sm font-medium">{shownEmail(row.email)}</p>
                <dl className="grid gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <div>Current role: <span className="text-foreground">{row.existing_role || "none"}</span></div>
                  <div>Requested: <span className="text-foreground">{row.requested_portal}{row.requested_role ? ` (${row.requested_role})` : ""}</span></div>
                  <div>
                    Email domain:{" "}
                    <span className={isIobmCampusEmail(row.email) ? "text-foreground" : "font-medium text-destructive"}>
                      {row.email?.split("@")[1] || "unknown"}
                      {isIobmCampusEmail(row.email) ? " (campus)" : " (not a campus address)"}
                    </span>
                  </div>
                  <div>Sign-in: <span className="text-foreground">{providerLabel(row.provider)}</span></div>
                  {row.created_at ? <div>Requested on: <span className="text-foreground">{formatPkDateTime(row.created_at)}</span></div> : null}
                </dl>
                <div className="flex flex-wrap gap-2">
                  {row.requested_portal === "faculty" && !isIobmCampusEmail(row.email) ? (
                    <p className="text-xs text-muted-foreground">Faculty and staff access needs a campus email. Ask this person to sign in with their IoBM account.</p>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={busy}
                      onClick={() =>
                        setPending({
                          title: `Change ${row.email || "this account"} to ${row.requested_portal}?`,
                          description: "This changes what the person can open. The reason is saved in the activity log.",
                          confirmLabel: "Override role",
                          needsReason: true,
                          body: { action: "override", userId: row.user_id, portal: row.requested_portal, conflictId: row.id },
                        })
                      }
                    >
                      Override to {row.requested_portal}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Merge duplicate accounts</h3>
        <p className="text-sm text-muted-foreground">Keep one account, move its campus sign-in onto it, and disable the other. You’ll see both people before anything changes.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input value={keepUserId} onChange={(e) => setKeepUserId(e.target.value)} placeholder="Email of the account to keep" aria-label="Email of the account to keep" />
          <Input value={absorbUserId} onChange={(e) => setAbsorbUserId(e.target.value)} placeholder="Email of the duplicate to disable" aria-label="Email of the duplicate to disable" />
        </div>
        <Button
          size="sm"
          className="rounded-full"
          disabled={busy || !keepUserId || !absorbUserId}
          onClick={() => void askMerge()}
        >
          Preview merge
        </Button>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Roster sync</h3>
        <p className="text-sm text-muted-foreground">
          One person per line: email, sign-in ID (optional), then student, alumni, faculty or departed.
        </p>
        <textarea
          aria-label="Campus roster"
          className="min-h-32 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
          value={roster}
          onChange={(e) => setRoster(e.target.value)}
          placeholder={"sara@iobm.edu.pk, SAML123, student\ngrad@gmail.com, , alumni\nleft@iobm.edu.pk, , departed"}
        />
        <label className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={strict} onChange={(e) => setStrict(e.target.checked)} />
          Remove access for anyone who is not on this roster
        </label>
        <Button
          size="sm"
          className="rounded-full"
          disabled={busy || !roster.trim()}
          onClick={() => void askRoster()}
        >
          Sync roster
        </Button>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">Linked campus accounts</h3>
        {!identities.length ? (
          <p className="text-sm text-muted-foreground">No linked accounts yet.</p>
        ) : (
          <ul className="space-y-2">
            {identities.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary/40 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{shownEmail(row.email)}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {providerLabel(row.provider)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={row.status} />
                  {row.status === "deprovisioned" ? (
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => void run({ action: "restore", userId: row.user_id })}>
                      Restore
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() =>
                        setPending({
                          title: `Deprovision ${row.email || "this account"}?`,
                          description: "They lose access until you restore them.",
                          confirmLabel: "Deprovision",
                          destructive: true,
                          body: { action: "deprovision", userId: row.user_id },
                        })
                      }>
                      Deprovision
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Dialog open={Boolean(pending)} onOpenChange={(open) => !busy && !open && (setPending(null), setReason(""))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{pending?.title}</DialogTitle>
            <DialogDescription>{pending?.description}</DialogDescription>
          </DialogHeader>
          {pending?.lines?.length ? (
            <ul className="max-h-48 space-y-1 overflow-auto rounded-xl bg-secondary/40 p-3 text-sm">
              {pending.lines.map((line) => (
                <li key={line} className="truncate">{line}</li>
              ))}
            </ul>
          ) : null}
          {pending?.needsReason ? (
            <label className="space-y-1 text-sm">
              <span className="font-medium">Reason (required)</span>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Confirmed with the department head that this person joined CDC." />
            </label>
          ) : null}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => { setPending(null); setReason("") }}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={pending?.destructive ? "destructive" : "default"}
              className="rounded-full"
              loading={busy}
              disabled={Boolean(pending?.needsReason) && reason.trim().length < 5}
              onClick={() => pending && void run(pending.needsReason ? { ...pending.body, note: reason.trim() } : pending.body)}
            >
              {pending?.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
