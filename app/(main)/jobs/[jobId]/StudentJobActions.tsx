"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { useContactWarning } from "@/lib/hooks/use-contact-warning"
import { Bookmark, X, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { applyHref, jobAsksQuestions } from "@/lib/jobs/screening"
import { useRouter } from "next/navigation"

type Direction = "right" | "left" | "saved"

export function StudentJobActions({
  userId,
  jobId,
  jobTitle,
  companyName,
  screeningQuestions,
  closed = false,
  profileIncomplete = false,
}: {
  userId: string
  jobId: string
  jobTitle: string
  companyName?: string | null
  screeningQuestions?: unknown
  /** Application deadline has passed; only existing responses are shown. */
  closed?: boolean
  /** Missing a mandatory CV or gender: send them to the apply page, which explains what's needed. */
  profileIncomplete?: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()
  const { checkContact, contactWarning } = useContactWarning(userId)
  const needsApplyForm = profileIncomplete || jobAsksQuestions({ screening_questions: screeningQuestions })
  const [direction, setDirection] = useState<Direction | null>(null)
  const [loadingState, setLoadingState] = useState<"idle" | "fetch" | "act">("fetch")
  const [pendingAction, setPendingAction] = useState<Direction | null>(null)

  const loadSwipe = useCallback(() => {
    return createClient()
      .from("job_swipes")
      .select("direction")
      .eq("student_id", userId)
      .eq("job_id", jobId)
      .maybeSingle()
      .then(({ data }) => {
        setDirection((data?.direction as Direction | undefined) ?? null)
        setLoadingState("idle")
      })
  }, [userId, jobId])

  useEffect(() => {
    void loadSwipe()
  }, [loadSwipe])

  const act = async (next: Direction) => {
    if (next === "right" && needsApplyForm) {
      router.push(applyHref(jobId))
      return
    }
    if (next === "right" && (await checkContact()) === "stop") return
    setLoadingState("act")
    setPendingAction(next)
    const supabase = createClient()
    const { error } = await supabase.from("job_swipes").insert({
      student_id: userId,
      job_id: jobId,
      direction: next,
    })
    if (error) {
      const dup = error.message.toLowerCase().includes("duplicate") || error.code === "23505"
      toast({
        variant: "destructive",
        title: "Could not save",
        description: dup ? "You already responded to this role." : error.message,
      })
      setPendingAction(null)
      setLoadingState("idle")
      void loadSwipe()
      return
    }
    setDirection(next)
    if (next === "right") {
      toast({ title: "Applied", description: jobTitle })
    } else if (next === "saved") {
      toast({ title: "Saved for later" })
    }
    setPendingAction(null)
    setLoadingState("idle")
  }

  /** Apply to a role already saved or passed on: one response per job, so the old one goes first. */
  const undoAndApply = async () => {
    // The apply page takes it from here; a saved role stays saved until the form is sent.
    if (direction === "saved" && needsApplyForm) {
      router.push(applyHref(jobId))
      return
    }
    // The apply form asks for itself; asking here too would be twice.
    if (!needsApplyForm && (await checkContact()) === "stop") return
    setLoadingState("act")
    setPendingAction("right")
    const supabase = createClient()
    await supabase.from("job_swipes").delete().eq("student_id", userId).eq("job_id", jobId)
    if (needsApplyForm) {
      setPendingAction(null)
      setLoadingState("idle")
      router.push(applyHref(jobId))
      return
    }
    const { error } = await supabase.from("job_swipes").insert({
      student_id: userId,
      job_id: jobId,
      direction: "right",
    })
    if (error) {
      toast({ variant: "destructive", title: "Could not apply", description: error.message })
      setPendingAction(null)
      setLoadingState("idle")
      void loadSwipe()
      return
    }
    setDirection("right")
    toast({ title: "Applied", description: jobTitle })
    setPendingAction(null)
    setLoadingState("idle")
  }

  if (loadingState === "fetch") {
    return (
      <div className="space-y-4" role="status" aria-label="Loading your status">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-11 w-full rounded-full" />
        <Skeleton className="h-11 w-full rounded-full" />
      </div>
    )
  }

  if (direction === "right") {
    return (
      <div className="space-y-3">
        <p className="flex items-center gap-2 font-semibold text-sj-ink">
          <Check className="size-4 shrink-0 text-sj-green" strokeWidth={2.5} aria-hidden />
          You applied
        </p>
        <p className="text-sm text-sj-ink-2">Recruiters see your profile when they review applicants.</p>
        <Button variant="outline" className="h-11 w-full" asChild>
          <Link href="/matches">View applications</Link>
        </Button>
      </div>
    )
  }

  if (closed) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-sj-ink-2">Applications for this role have closed. You can still browse similar openings.</p>
        <Button className="h-11 w-full" asChild>
          <Link href="/discover">Discover more roles</Link>
        </Button>
      </div>
    )
  }

  if (direction === "saved" || direction === "left") {
    const saved = direction === "saved"
    return (
      <div className="space-y-2.5">
        {contactWarning}
        <p className="pb-1 text-sm text-sj-ink-2">
          {saved ? "Saved for later. Apply when you’re ready." : "You passed on this listing. If that was a mistake, undo and apply."}
        </p>
        <Button
          type="button"
          variant="gradient"
          className="h-11 w-full"
          loading={pendingAction === "right"}
          loadingText="Applying…"
          onClick={() => void undoAndApply()}
        >
          {saved ? "Apply" : "Undo & apply"}
        </Button>
        <Button variant="outline" className="h-11 w-full" asChild>
          <Link href={saved ? "/saved" : "/discover"}>{saved ? "View saved roles" : "Discover more roles"}</Link>
        </Button>
      </div>
    )
  }

  const busy = loadingState === "act"

  return (
    <div className="space-y-2.5">
      {contactWarning}
      <p className="pb-1 text-sm text-sj-ink-2">Applying sends your profile and CV to {companyName || "the employer"}.</p>
      <Button
        type="button"
        variant="gradient"
        className="h-11 w-full"
        disabled={busy}
        loading={pendingAction === "right"}
        loadingText="Applying…"
        onClick={() => void act("right")}
      >
        Apply
      </Button>
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={busy}
          loading={pendingAction === "saved"}
          loadingText="Saving…"
          onClick={() => void act("saved")}
        >
          <Bookmark strokeWidth={1.75} aria-hidden />
          Save
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11"
          disabled={busy}
          loading={pendingAction === "left"}
          loadingText="Passing…"
          onClick={() => void act("left")}
        >
          <X strokeWidth={1.75} aria-hidden />
          Not for me
        </Button>
      </div>
    </div>
  )
}
