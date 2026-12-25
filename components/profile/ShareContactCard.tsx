"use client"

import { useState } from "react"
import { Lock, Phone } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { cn } from "@/lib/utils"

/** DEV-90 student setting: employers I'm connected with see my phone and personal email. On by default. */
export function ShareContactCard({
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
    const { error } = await createClient().from("student_profiles").update({ share_contact: next }).eq("id", userId)
    setBusy(false)
    if (error) {
      setOn(!next)
      toast({ variant: "destructive", title: "Couldn’t save this setting", description: "Try again in a moment." })
      return
    }
    toast({
      title: next ? "Employers you connect with can see your contact details" : "Your contact details are hidden from employers",
      description: next ? undefined : "Your CV isn’t changed. Remove your phone, email or address from it if you want those private too.",
    })
  }

  return (
    <section id="share-contact" aria-labelledby="share-contact-heading" className="scroll-mt-24 rounded-2xl border border-sj-line bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              on ? "bg-sj-lav text-sj-violet-deep" : "border border-sj-line text-sj-muted"
            )}
          >
            {on ? <Phone className="h-4 w-4" aria-hidden /> : <Lock className="h-4 w-4" aria-hidden />}
          </span>
          <div>
            <h2 id="share-contact-heading" className="font-display text-lg font-bold text-sj-ink">
              Share my contact details with employers
            </h2>
            <p className="mt-0.5 text-sm text-sj-muted">
              Employers you connect with see your phone number and personal email. Your career office can always see them. This
              doesn’t change your CV: anything written in it is still visible to employers you apply to.
            </p>
            <p className="mt-2 text-sm font-medium text-sj-ink-2">
              {on ? "On: employers you connect with can see them." : "Off: employers can’t see them on your profile."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="share-contact-heading"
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
