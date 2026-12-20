"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { getInitials } from "@/lib/utils"

export type MentorRequestItem = {
  id: string
  /** Null when the student's profile can't be read by this mentor. */
  name: string | null
  study: string | null
  topic: string | null
  note: string | null
}

/** Pending mentorship requests on the alumni home. The full history lives on /mentorship. */
export function MentorRequestList({ mentorId, items }: { mentorId: string; items: MentorRequestItem[] }) {
  const { toast } = useToast()
  const router = useRouter()
  const [answered, setAnswered] = useState<string[]>([])
  const [busy, setBusy] = useState<{ id: string; status: "accepted" | "declined" } | null>(null)
  const open = items.filter((item) => !answered.includes(item.id))

  const decide = async (id: string, status: "accepted" | "declined") => {
    setBusy({ id, status })
    const { error } = await createClient()
      .from("mentorship_requests")
      .update({ status, decided_at: new Date().toISOString() })
      .eq("id", id)
      .eq("mentor_id", mentorId)
    setBusy(null)
    if (error) {
      toast({ variant: "destructive", title: "Couldn’t update", description: error.message })
      return
    }
    setAnswered((prev) => [...prev, id])
    toast({ title: status === "accepted" ? "Request accepted" : "Request declined" })
    router.refresh()
  }

  return (
    <section aria-labelledby="mentor-requests-heading" className="rounded-2xl border border-sj-line bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="mentor-requests-heading" className="font-heading text-lg font-semibold">
          Mentorship requests
        </h2>
        {open.length ? (
          <span className="rounded-full bg-sj-lav px-2.5 py-1 text-xs font-semibold text-sj-violet-deep">{open.length} new</span>
        ) : (
          <Link href="/mentorship" className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-ink hover:underline">
            See all
          </Link>
        )}
      </div>
      {open.length ? (
        <ul className="mt-2 divide-y divide-sj-line">
          {open.slice(0, 5).map((item) => {
            const who = item.name || "A student"
            return (
              <li key={item.id} className="flex flex-wrap items-center gap-3 py-3.5">
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sj-lav text-sm font-bold text-sj-violet-deep"
                >
                  {getInitials(who)}
                </span>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="break-words text-sm font-semibold text-sj-ink">{[who, item.study].filter(Boolean).join(" · ")}</p>
                  <p className="break-words text-[0.8125rem] text-sj-muted">{item.note || item.topic || "Wants to talk to you"}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 sm:h-9"
                    aria-label={`Decline ${who}`}
                    disabled={busy !== null}
                    loading={busy?.id === item.id && busy.status === "declined"}
                    onClick={() => void decide(item.id, "declined")}
                  >
                    Decline
                  </Button>
                  <Button
                    type="button"
                    className="h-11 sm:h-9"
                    aria-label={`Accept ${who}`}
                    disabled={busy !== null}
                    loading={busy?.id === item.id && busy.status === "accepted"}
                    onClick={() => void decide(item.id, "accepted")}
                  >
                    Accept
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-sj-muted">No new requests. When a student asks for your advice, you can answer here.</p>
      )}
      {open.length > 5 ? (
        <Link href="/mentorship" className="inline-flex min-h-11 items-center text-sm font-semibold text-sj-ink hover:underline">
          See all requests
        </Link>
      ) : null}
    </section>
  )
}
