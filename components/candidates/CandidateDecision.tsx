"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useToast } from "@/lib/hooks/use-toast"
import { friendlyDbError } from "@/lib/db-errors"
import { isUniqueViolation } from "@/lib/swipe/errors"
import { undoCandidateSwipe } from "@/lib/swipe/undo"

type Direction = "right" | "left"

/** Shortlist or pass for one job: the same decision as the Candidates page, from the full profile. */
export function CandidateDecision({
  recruiterId,
  studentId,
  jobId,
  jobTitle,
  applied,
  decision,
  stageLabel,
  chatHref,
}: {
  recruiterId: string
  studentId: string
  jobId: string
  jobTitle: string
  applied: boolean
  decision: Direction | null
  /** Pipeline stage once a chat is open for this job. */
  stageLabel: string | null
  chatHref: string | null
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState<Direction | "undo" | null>(null)

  const decide = async (direction: Direction) => {
    setBusy(direction)
    const { error } = await createClient()
      .from("candidate_swipes")
      .insert({ recruiter_id: recruiterId, student_id: studentId, job_id: jobId, direction })
    setBusy(null)
    if (error && !isUniqueViolation(error)) {
      toast({
        variant: "destructive",
        title: direction === "right" ? "Couldn’t shortlist" : "Couldn’t save",
        description: friendlyDbError(error, "save your decision"),
      })
      return
    }
    toast({ title: direction === "right" ? "Shortlisted" : "Marked as not a fit", description: jobTitle })
    router.refresh()
  }

  const undo = async () => {
    setBusy("undo")
    const result = await undoCandidateSwipe(createClient(), { recruiterId, studentId, jobId })
    setBusy(null)
    if (!result.ok) {
      toast({ variant: "destructive", title: "Couldn’t undo", description: result.message ?? "Try again." })
      return
    }
    router.refresh()
  }

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-sj-ink">Decision</h2>
          <p className="text-[0.8125rem] text-sj-muted">For {jobTitle}</p>
        </div>
        {stageLabel ? (
          <>
            <p className="text-sm text-sj-ink">
              In your pipeline: <span className="font-semibold">{stageLabel}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {chatHref ? (
                <Button asChild className="h-11 sm:h-10">
                  <Link href={chatHref}>Open chat</Link>
                </Button>
              ) : null}
              <Button asChild variant="outline" className="h-11 sm:h-10">
                <Link href={`/matches?job=${jobId}`}>Open pipeline</Link>
              </Button>
            </div>
          </>
        ) : decision ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-sj-ink">
              {decision === "right" ? "Shortlisted. A chat opens when they apply." : "Marked as not a fit."}
            </p>
            <Button type="button" variant="outline" className="h-11 sm:h-9" loading={busy === "undo"} loadingText="Undoing…" onClick={() => void undo()}>
              Undo
            </Button>
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 flex-1"
                disabled={busy !== null}
                loading={busy === "left"}
                onClick={() => void decide("left")}
              >
                Not a fit
              </Button>
              <Button
                type="button"
                className="h-11 flex-1"
                disabled={busy !== null}
                loading={busy === "right"}
                onClick={() => void decide("right")}
              >
                Shortlist
              </Button>
            </div>
            <p className="text-[0.8125rem] leading-relaxed text-sj-muted">
              {applied
                ? "Shortlisting opens a chat. “Not a fit” hides them from this job."
                : "They haven’t applied yet. A chat opens once you’re both interested."}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
