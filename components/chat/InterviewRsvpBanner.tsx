"use client"

import { useEffect, useState } from "react"
import { Calendar } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { interviewFormatFromNote, interviewFormatLabel } from "@/lib/hiring/interview-invite"
import { Button } from "@/components/ui/button"
import { APP_TIMEZONE_LABEL, formatPkDateTime } from "@/lib/datetime"

type Proposal = {
  id: string
  proposed_by: string
  proposed_at: string
  location_or_link: string | null
  note: string | null
  status: string
}

type Action = "accepted" | "declined" | "cancelled"

/**
 * The live interview for this chat: the invitee accepts or declines, the proposer cancels
 * (after a confirm). `refreshKey` changes when a new message arrives, so a proposal sent from
 * this chat, or answered on the other side, shows without a reload.
 */
export function InterviewRsvpBanner({
  conversationId,
  currentUserId,
  refreshKey,
  onChanged,
}: {
  conversationId: string
  currentUserId: string
  matchId?: string | null
  refreshKey?: number
  onChanged?: () => void
}) {
  const { toast } = useToast()
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [busy, setBusy] = useState<Action | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    void supabase
      .from("interview_proposals")
      .select("id, proposed_by, proposed_at, location_or_link, note, status")
      .eq("conversation_id", conversationId)
      .in("status", ["pending", "accepted"])
      .gte("proposed_at", new Date(Date.now() - 2 * 3600_000).toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setProposal((data as Proposal | null) ?? null)
      })
    return () => {
      cancelled = true
    }
  }, [conversationId, refreshKey])

  if (!proposal) return null

  const when = `${formatPkDateTime(proposal.proposed_at)} (${APP_TIMEZONE_LABEL})`
  const formatLabel = interviewFormatLabel(interviewFormatFromNote(proposal.note))
  const mine = proposal.proposed_by === currentUserId
  const accepted = proposal.status === "accepted"

  const act = async (status: Action) => {
    setBusy(status)
    const res = await fetch(`/api/interviews/${proposal.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }).catch(() => null)
    const body = (await res?.json().catch(() => null)) as { error?: string } | null
    setBusy(null)
    setConfirmCancel(false)
    if (!res?.ok) {
      toast({ variant: "destructive", title: "Couldn’t update the interview", description: body?.error || "Check your connection and try again." })
      return
    }
    setProposal(status === "accepted" ? { ...proposal, status } : null)
    toast({
      title: status === "accepted" ? "Interview accepted" : status === "declined" ? "Interview declined" : "Interview cancelled",
      description: status === "cancelled" ? "They’ve been told in this chat." : undefined,
    })
    onChanged?.()
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-sj-line bg-sj-lav-2 px-4 py-2.5">
      <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 basis-56 break-words text-[0.8125rem] font-medium text-sj-ink">
        {accepted ? "Interview confirmed" : mine ? "Interview proposed, waiting for a reply" : "Interview request"} · {when}
        {formatLabel ? ` · ${formatLabel}` : ""}
        {proposal.location_or_link ? ` · ${proposal.location_or_link}` : ""}
      </p>
      {mine ? (
        confirmCancel ? (
          <>
            <span className="text-xs text-muted-foreground">Cancel this interview?</span>
            <Button type="button" size="sm" variant="ghost" className="h-11 rounded-full sm:h-8" onClick={() => setConfirmCancel(false)}>
              Keep it
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-11 rounded-full sm:h-8"
              loading={busy === "cancelled"}
              loadingText="Cancelling…"
              onClick={() => void act("cancelled")}
            >
              Cancel interview
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" className="h-11 rounded-full sm:h-8" onClick={() => setConfirmCancel(true)}>
            Cancel
          </Button>
        )
      ) : accepted ? null : (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 rounded-full sm:h-8"
            disabled={busy !== null}
            loading={busy === "declined"}
            loadingText="Declining…"
            onClick={() => void act("declined")}
          >
            Decline
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-11 rounded-full sm:h-8"
            disabled={busy !== null}
            loading={busy === "accepted"}
            loadingText="Accepting…"
            onClick={() => void act("accepted")}
          >
            Accept
          </Button>
        </>
      )}
    </div>
  )
}
