"use client"

import { useState } from "react"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** Asks the SwypeJobs team to delete the account. Nothing is removed until a person handles the request. */
export function DeleteAccountCard() {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async () => {
    setError(null)
    setSending(true)
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ improve: "ACCOUNT DELETION REQUEST: please delete my account and personal data." }),
    }).catch(() => null)
    const json = (await res?.json().catch(() => null)) as { error?: string } | null
    setSending(false)
    if (!res?.ok) return setError(json?.error || "Couldn’t send the request. Check your connection and try again.")
    setSent(true)
    setOpen(false)
    toast({ title: "Deletion request sent", description: "The SwypeJobs team will handle it. Your account works until then." })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-heading text-lg">Delete account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {sent
            ? "Your request has been sent. Your account keeps working until the team deletes it."
            : "Ask the SwypeJobs team to delete your account and personal data."}
        </p>
        <Button type="button" variant="outline" className="rounded-full" disabled={sent} onClick={() => setOpen(true)}>
          {sent ? "Request sent" : "Request account deletion"}
        </Button>
      </CardContent>

      <Dialog open={open} onOpenChange={(next) => !sending && setOpen(next)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Request account deletion?</DialogTitle>
            <DialogDescription>
              The SwypeJobs team deletes your account by hand. Once it is deleted, your profile, applications and messages can’t be
              brought back.
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <p className="text-sm font-medium text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sending} onClick={() => setOpen(false)}>
              Keep my account
            </Button>
            <Button type="button" variant="destructive" loading={sending} onClick={() => void send()}>
              Send request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
