"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCircle2, ClipboardCheck, ShieldAlert } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ToastAction } from "@/components/ui/toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { DashboardEmptyState } from "@/components/dashboard/DashboardEmptyState"
import { APPROVALS_CHANGED_EVENT } from "@/lib/hooks/use-pending-approvals"
import { useToast } from "@/lib/hooks/use-toast"
import { formatPkDate } from "@/lib/datetime"
import { humanLabel } from "@/lib/status-label"
import { cn } from "@/lib/utils"

export type ApprovalStatus = "pending" | "approved" | "held" | "rejected"

export type ApprovalItem = {
  jobId: string
  title: string
  company: string
  companyVerified: boolean
  jobType: string | null
  location: string | null
  pay: string | null
  description: string | null
  skills: string[]
  deadline: string | null
  postedAt: string
  isActive: boolean
  status: ApprovalStatus
  reason: string | null
  reviewedAt: string | null
  unreviewed: boolean
}

const TABS: { id: ApprovalStatus; label: string }[] = [
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "held", label: "On hold" },
  { id: "rejected", label: "Declined" },
]

async function decide(jobIds: string[], status: ApprovalStatus, reason?: string) {
  const res = await fetch("/api/campus/job-reviews", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jobIds, status, reason }),
  })
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  if (!res.ok) throw new Error(body.error || "Could not save the decision.")
}

export function ApprovalsInbox({
  items: initial,
  initialTab,
  canDecide,
  canEdit,
  campus,
}: {
  items: ApprovalItem[]
  initialTab: ApprovalStatus
  canDecide: boolean
  canEdit: boolean
  campus: string | null
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [items, setItems] = useState(initial)
  const [tab, setTab] = useState<ApprovalStatus>(initialTab)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [reasonFor, setReasonFor] = useState<{ ids: string[]; status: "held" | "rejected" } | null>(null)
  const [reason, setReason] = useState("")
  // 134 pending jobs is a very long page on a phone: show 25 at a time.
  const PAGE = 25
  const [limit, setLimit] = useState(PAGE)
  // Phones only show a preview for a row the user tapped (desktop always previews the active row).
  const [tapped, setTapped] = useState<string | null>(null)

  useEffect(() => setItems(initial), [initial])

  const counts = useMemo(() => {
    const c: Record<ApprovalStatus, number> = { pending: 0, approved: 0, held: 0, rejected: 0 }
    for (const item of items) c[item.status] += 1
    return c
  }, [items])

  // Stable order: newest first, never re-sorted after a decision (no list jump under the cursor).
  const visible = useMemo(() => items.filter((item) => item.status === tab), [items, tab])
  const active = visible.find((item) => item.jobId === activeId) || visible[0] || null

  const switchTab = (next: ApprovalStatus) => {
    setTab(next)
    setSelected(new Set())
    setActiveId(null)
    setTapped(null)
    setLimit(PAGE)
    const url = new URL(window.location.href)
    url.searchParams.set("tab", next)
    window.history.replaceState(null, "", url.toString())
  }

  const apply = useCallback(
    async (ids: string[], status: ApprovalStatus, why?: string) => {
      if (!ids.length) return
      const before = new Map(items.filter((i) => ids.includes(i.jobId)).map((i) => [i.jobId, i.status]))
      const nextStatus: ApprovalStatus = status
      // Move the cursor to the next row before the current one leaves this tab.
      const idx = visible.findIndex((i) => i.jobId === active?.jobId)
      const nextActive = visible.filter((i) => !ids.includes(i.jobId))[Math.max(0, Math.min(idx, visible.length - ids.length - 1))]
      setItems((prev) => prev.map((i) => (ids.includes(i.jobId) ? { ...i, status: nextStatus, reason: why || null, unreviewed: false } : i)))
      setSelected(new Set())
      setActiveId(nextActive?.jobId || null)
      // On phones, open the next job so a reviewer can work down the queue.
      setTapped((cur) => (cur && ids.includes(cur) ? nextActive?.jobId || null : cur))
      setBusy(true)
      try {
        await decide(ids, status, why)
        const label = status === "approved" ? "Approved" : status === "rejected" ? "Declined" : status === "held" ? "Put on hold" : "Moved back"
        toast({
          title: `${label}${ids.length > 1 ? ` · ${ids.length} jobs` : ""}`,
          action:
            status === "pending" ? undefined : (
              <ToastAction
                altText="Undo"
                onClick={() => {
                  setItems((prev) => prev.map((i) => (before.has(i.jobId) ? { ...i, status: before.get(i.jobId)! } : i)))
                  void Promise.all(
                    [...new Set(before.values())].map((prevStatus) =>
                      decide(
                        [...before.entries()].filter(([, s]) => s === prevStatus).map(([id]) => id),
                        prevStatus,
                        prevStatus === "held" || prevStatus === "rejected" ? "Restored after undo" : undefined
                      )
                    )
                  ).catch(() => toast({ variant: "destructive", title: "Undo failed. Refresh and try again." }))
                }}
              >
                Undo
              </ToastAction>
            ),
        })
        router.refresh()
        window.dispatchEvent(new Event(APPROVALS_CHANGED_EVENT))
      } catch (error) {
        setItems((prev) => prev.map((i) => (before.has(i.jobId) ? { ...i, status: before.get(i.jobId)! } : i)))
        toast({ variant: "destructive", title: error instanceof Error ? error.message : "Could not save the decision." })
      } finally {
        setBusy(false)
      }
    },
    [active?.jobId, items, router, toast, visible]
  )

  const askReason = (ids: string[], status: "held" | "rejected") => {
    setReason("")
    setReasonFor({ ids, status })
  }

  // Keyboard: j/k move, a approve, h hold, x select.
  useEffect(() => {
    if (!canDecide) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (reasonFor || target.closest("input, textarea, select, [contenteditable=true]")) return
      const idx = visible.findIndex((i) => i.jobId === active?.jobId)
      if (e.key === "j" || e.key === "ArrowDown") {
        const nextIdx = Math.min(visible.length - 1, idx + 1)
        const next = visible[nextIdx]
        if (next) setActiveId(next.jobId)
        if (nextIdx >= limit) setLimit((n) => n + PAGE)
      } else if (e.key === "k" || e.key === "ArrowUp") {
        const prev = visible[Math.max(0, idx - 1)]
        if (prev) setActiveId(prev.jobId)
      } else if (e.key === "a" && active && tab !== "approved" && !busy) {
        void apply([active.jobId], "approved")
      } else if (e.key === "h" && active && tab !== "held") {
        askReason([active.jobId], "held")
      } else if (e.key === "x" && active) {
        setSelected((prev) => {
          const next = new Set(prev)
          if (next.has(active.jobId)) next.delete(active.jobId)
          else next.add(active.jobId)
          return next
        })
      } else {
        return
      }
      e.preventDefault()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [active, apply, busy, canDecide, limit, reasonFor, tab, visible])

  const allSelected = visible.length > 0 && visible.every((i) => selected.has(i.jobId))
  const shown = visible.slice(0, limit)

  const renderDetail = (item: ApprovalItem) => (
    <>
              <div className="space-y-1">
                <h2 className="font-heading text-lg font-semibold">{item.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {[item.company, item.jobType ? humanLabel(item.jobType) : null, item.location].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm font-medium">{item.pay || <span className="text-destructive">No pay listed</span>}</p>
                {item.deadline ? <p className="text-xs text-muted-foreground">Apply by {formatPkDate(item.deadline)}</p> : null}
              </div>
              {item.reason ? (
                <p className="rounded-xl bg-secondary p-3 text-sm">
                  <span className="font-medium">Reason given:</span> {item.reason}
                </p>
              ) : null}
              <div className="max-h-72 overflow-auto whitespace-pre-line text-sm leading-relaxed">
                {item.description?.trim() || <span className="text-destructive">No description.</span>}
              </div>
              {item.skills.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {item.skills.map((s) => (
                    <Badge key={s} variant="secondary" className="font-normal">{s}</Badge>
                  ))}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {canDecide && tab !== "approved" ? (
                  <Button className="rounded-full" disabled={busy} onClick={() => void apply([item.jobId], "approved")}>
                    Approve
                  </Button>
                ) : null}
                {canDecide && tab !== "held" ? (
                  <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => askReason([item.jobId], "held")}>
                    Hold
                  </Button>
                ) : null}
                {canDecide && tab !== "rejected" ? (
                  <Button variant="ghost" className="rounded-full text-destructive" disabled={busy} onClick={() => askReason([item.jobId], "rejected")}>
                    Decline
                  </Button>
                ) : null}
                <Button asChild variant="ghost" className="ml-auto rounded-full">
                  <Link href={`/campus/jobs/${item.jobId}/preview?from=review`}>Student view</Link>
                </Button>
                {canEdit ? (
                  <Button asChild variant="ghost" className="rounded-full">
                    <Link href={`/campus/jobs/${item.jobId}/edit`}>Edit</Link>
                  </Button>
                ) : null}
              </div>
    </>
  )

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Review status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => switchTab(t.id)}
            className={cn(
              "min-h-11 rounded-full border px-4 text-sm font-medium transition sm:min-h-9",
              tab === t.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60"
            )}
          >
            {t.label} <span className="ml-1 tabular-nums opacity-80">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {!campus ? (
        <p className="rounded-xl bg-secondary p-3 text-sm">Pick a campus in the filter to approve jobs. Decisions are made per campus.</p>
      ) : null}

      {!visible.length ? (
        <DashboardEmptyState
          icon={tab === "pending" ? CheckCircle2 : ClipboardCheck}
          title={tab === "pending" ? "Nothing waiting" : tab === "approved" ? "No approved jobs yet" : tab === "held" ? "Nothing on hold" : "Nothing declined"}
          description={
            tab === "pending"
              ? "New jobs for your campus land here. Students can't see a job until you approve it."
              : "Jobs you decide on move here."
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="space-y-2">
            {canDecide ? (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) => setSelected(e.target.checked ? new Set(visible.map((i) => i.jobId)) : new Set())}
                  />
                  {selected.size ? `${selected.size} selected` : "Select all"}
                </label>
                {selected.size ? (
                  <div className="ml-auto flex flex-wrap gap-2">
                    {tab !== "approved" ? (
                      <Button size="sm" className="rounded-full" disabled={busy} onClick={() => void apply([...selected], "approved")}>
                        Approve {selected.size}
                      </Button>
                    ) : null}
                    {tab !== "held" ? (
                      <Button size="sm" variant="outline" className="rounded-full" disabled={busy} onClick={() => askReason([...selected], "held")}>
                        Hold {selected.size}
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">Keys: J/K move · A approve · H hold · X select</span>
                )}
              </div>
            ) : null}
            <ul className="space-y-2" aria-label={`${humanLabel(tab)} jobs`}>
              {shown.map((item) => (
                <li key={item.jobId}>
                  <div
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border px-3 py-3 transition",
                      active?.jobId === item.jobId ? "border-primary bg-secondary" : "border-transparent bg-secondary/40 hover:border-border"
                    )}
                  >
                    {canDecide ? (
                      <input
                        type="checkbox"
                        className="mt-1"
                        aria-label={`Select ${item.title}`}
                        checked={selected.has(item.jobId)}
                        onChange={(e) =>
                          setSelected((prev) => {
                            const next = new Set(prev)
                            if (e.target.checked) next.add(item.jobId)
                            else next.delete(item.jobId)
                            return next
                          })
                        }
                      />
                    ) : null}
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      aria-expanded={tapped === item.jobId}
                      onClick={() => {
                        setActiveId(item.jobId)
                        setTapped((cur) => (cur === item.jobId ? null : item.jobId))
                      }}
                    >
                      <p className="truncate text-sm font-medium">{item.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {[item.company, item.location, item.pay].filter(Boolean).join(" · ")}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {!item.companyVerified ? (
                          <Badge variant="outline" className="gap-1 font-normal text-destructive">
                            <ShieldAlert className="h-3 w-3" /> Company not verified
                          </Badge>
                        ) : null}
                        {item.unreviewed && item.isActive ? (
                          <Badge variant="outline" className="font-normal">Was live without review</Badge>
                        ) : null}
                        <span className="text-[11px] text-muted-foreground">Posted {formatPkDate(item.postedAt)}</span>
                      </div>
                    </button>
                  </div>
                  {tapped === item.jobId ? (
                    <div className="mt-2 space-y-4 rounded-2xl border border-border bg-card p-4 lg:hidden" aria-label="Job preview">
                      {renderDetail(item)}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {visible.length > shown.length ? (
              <Button variant="outline" className="h-11 w-full rounded-full" onClick={() => setLimit((n) => n + PAGE)}>
                Show {Math.min(PAGE, visible.length - shown.length)} more · {visible.length - shown.length} left
              </Button>
            ) : null}
          </div>

          {active ? (
            // Desktop: preview beside the list. Phones get it inline under the tapped row instead.
            <aside className="hidden space-y-4 rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-20 lg:block lg:self-start" aria-label="Job preview">
              {renderDetail(active)}
            </aside>
          ) : null}
        </div>
      )}

      <Dialog open={Boolean(reasonFor)} onOpenChange={(open) => !open && setReasonFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reasonFor?.status === "rejected" ? "Decline" : "Hold"} {reasonFor && reasonFor.ids.length > 1 ? `${reasonFor.ids.length} jobs` : "this job"}?
            </DialogTitle>
            <DialogDescription>
              {reasonFor?.status === "rejected"
                ? "The job won’t show to your students. The employer sees this reason."
                : "The employer sees this reason, so say what they need to change."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              reasonFor?.status === "rejected"
                ? "e.g. We can’t verify this company, or the role is outside our placement policy."
                : "e.g. Add the monthly stipend and the office city."
            }
          />
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" className="rounded-full" onClick={() => setReasonFor(null)}>
              Cancel
            </Button>
            <Button
              variant={reasonFor?.status === "rejected" ? "destructive" : "default"}
              className="rounded-full"
              disabled={reason.trim().length < 5 || busy}
              onClick={() => {
                if (!reasonFor) return
                const { ids, status } = reasonFor
                setReasonFor(null)
                void apply(ids, status, reason.trim())
              }}
            >
              {reasonFor?.status === "rejected" ? "Decline" : "Put on hold"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
