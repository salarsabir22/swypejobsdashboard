"use client"

import { useCallback, useRef, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const KEY_PREFIX = "swypejobs:contact-warning:"

/** clear: nothing to warn about. continue: warned, apply anyway. stop: don't apply. */
export type ContactWarningResult = "clear" | "continue" | "stop"

function readSeen(userId: string) {
  try {
    return window.localStorage.getItem(KEY_PREFIX + userId) !== null
  } catch {
    return false
  }
}

/**
 * DEV-90: a student who hides their contact details is told once, before their first application,
 * that the CV itself may still show them. Await `checkContact()` before applying and render
 * `contactWarning` somewhere in the component.
 */
export function useContactWarning(userId: string): {
  checkContact: () => Promise<ContactWarningResult>
  contactWarning: ReactNode
} {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const shares = useRef<boolean | null>(null)
  const busy = useRef(false)
  const answer = useRef<((result: ContactWarningResult) => void) | null>(null)

  const checkContact = useCallback(async (): Promise<ContactWarningResult> => {
    if (busy.current) return "stop"
    if (readSeen(userId)) return "clear"
    busy.current = true
    try {
      if (shares.current === null) {
        // A database without the column yet shares contact details, as before.
        const { data } = await createClient().from("student_profiles").select("share_contact").eq("id", userId).maybeSingle()
        shares.current = (data as { share_contact?: boolean | null } | null)?.share_contact !== false
      }
      if (shares.current) return "clear"
      return await new Promise<ContactWarningResult>((resolve) => {
        answer.current = resolve
        setOpen(true)
      })
    } finally {
      busy.current = false
    }
  }, [userId])

  const finish = (result: ContactWarningResult) => {
    setOpen(false)
    answer.current?.(result)
    answer.current = null
  }

  const contactWarning = (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : finish("stop"))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Check your CV before you apply</DialogTitle>
          <DialogDescription>
            Swiping right sends your profile and CV to the employer. You have chosen not to share your contact details, but
            any phone number, email or address written in your CV will still be visible. SwypeJobs does not remove these
            details. To keep them private, update your CV before applying.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => finish("stop")}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => {
              finish("stop")
              router.push("/profile#profile-cv")
            }}
          >
            Review my CV
          </Button>
          <Button
            type="button"
            className="rounded-full"
            onClick={() => {
              try {
                window.localStorage.setItem(KEY_PREFIX + userId, new Date().toISOString())
              } catch {
                // Private mode: they are asked again next time.
              }
              finish("continue")
            }}
          >
            Continue and apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { checkContact, contactWarning }
}
