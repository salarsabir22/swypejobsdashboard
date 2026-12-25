"use client"

import { useState } from "react"
import { Globe, Lock } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { cn } from "@/lib/utils"

/**
 * DEV-72 student setting: "Anyone" can see my profile. Off by default. Verified employers and
 * the career office can always see it; this only decides people outside SwypeJobs.
 */
export function PublicProfileCard({
  userId,
  initialOn,
  available,
}: {
  userId: string
  initialOn: boolean
  /** False until the database update adding the setting is applied. */
  available: boolean
}) {
  const { toast } = useToast()
  const [on, setOn] = useState(initialOn)
  const [busy, setBusy] = useState(false)

  const toggle = async () => {
    const next = !on
    setOn(next)
    setBusy(true)
    const { error } = await createClient().from("student_profiles").update({ public_profile: next }).eq("id", userId)
    setBusy(false)
    if (error) {
      setOn(!next)
      toast({ variant: "destructive", title: "Couldn’t save this setting", description: "Try again in a moment." })
      return
    }
    toast({
      title: next ? "Anyone with the link can see your profile" : "Your profile is private",
      description: next
        ? "People outside SwypeJobs can now open your profile link. Your CV, CGPA and contact details stay hidden."
        : "Only verified employers and your career office can see it now.",
    })
  }

  return (
    <section id="public-profile" aria-labelledby="public-profile-heading" className="scroll-mt-24 rounded-2xl border border-sj-line bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              on ? "bg-sj-lav text-sj-violet-deep" : "border border-sj-line text-sj-muted"
            )}
          >
            {on ? <Globe className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
          </span>
          <div>
            <h2 id="public-profile-heading" className="font-display text-lg font-bold text-sj-ink">
              Anyone can see my profile
            </h2>
            <p className="mt-0.5 text-sm text-sj-muted">
              Lets people outside SwypeJobs open your profile link and see your name, photo, about, education, experience,
              skills and links. Your CV, CGPA and contact details are never shown to them. Verified employers and your
              career office can always see your profile, whatever you choose here.
            </p>
            <p className="mt-2 text-sm font-medium text-sj-ink-2">
              {on ? "On: anyone with the link can see your profile." : "Off: people outside SwypeJobs can’t see your profile."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="public-profile-heading"
          disabled={busy || !available}
          onClick={() => void toggle()}
          className={cn(
            "relative mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sj-violet focus-visible:ring-offset-2 disabled:opacity-50",
            on ? "bg-sj-violet" : "bg-sj-line-2"
          )}
        >
          <span
            className={cn(
              "inline-block h-5 w-5 rounded-full bg-white keep-white shadow transition-transform",
              on ? "translate-x-[22px]" : "translate-x-0.5"
            )}
          />
        </button>
      </div>
      {!available ? <p className="mt-3 text-sm text-sj-muted">This setting will be available soon.</p> : null}
    </section>
  )
}
