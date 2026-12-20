"use client"

import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useToast } from "@/lib/hooks/use-toast"
import { validateReferral, type ReferralErrors } from "@/lib/campus/referrals"

/** "Refer from your company" for alumni (QA FEAT-8): sends a lead to the career office. */
export function ReferralDialog({ children, defaultCompany = "" }: { children: ReactNode; defaultCompany?: string }) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [company, setCompany] = useState(defaultCompany)
  const [role, setRole] = useState("")
  const [link, setLink] = useState("")
  const [note, setNote] = useState("")
  const [errors, setErrors] = useState<ReferralErrors & { form?: string }>({})
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const { errors: clientErrors } = validateReferral({ company, role, link, note })
    setErrors(clientErrors)
    const first = (["company", "role", "link", "note"] as const).find((k) => clientErrors[k])
    if (first) {
      document.getElementById(`referral-${first}`)?.focus()
      return
    }
    setBusy(true)
    const res = await fetch("/api/referrals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company, role, link, note }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string; errors?: ReferralErrors } | null
    setBusy(false)
    if (!res.ok) {
      setErrors({ ...(body?.errors || {}), form: body?.error || "Couldn’t send the referral. Try again." })
      return
    }
    setOpen(false)
    setCompany(defaultCompany)
    setRole("")
    setLink("")
    setNote("")
    setErrors({})
    toast({ title: "Referral sent", description: "Your career office will follow up with the employer." })
  }

  const field = (key: keyof ReferralErrors) => ({
    "aria-invalid": Boolean(errors[key]) || undefined,
    "aria-describedby": errors[key] ? `referral-${key}-error` : undefined,
  })
  const error = (key: keyof ReferralErrors) =>
    errors[key] ? (
      <p id={`referral-${key}-error`} className="text-xs text-destructive">
        {errors[key]}
      </p>
    ) : null

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Refer a job</DialogTitle>
          <DialogDescription>
            Share an opening and your career office will contact the employer to bring it to students.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          {errors.form ? (
            <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {errors.form}
            </p>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="referral-company">Company</Label>
            <Input id="referral-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} {...field("company")} />
            {error("company")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="referral-role">Role or team</Label>
            <Input
              id="referral-role"
              placeholder="e.g. Summer analyst interns, Finance"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              maxLength={120}
              {...field("role")}
            />
            {error("role")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="referral-link">Job link (optional)</Label>
            <Input
              id="referral-link"
              inputMode="url"
              placeholder="https://"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              {...field("link")}
            />
            {error("link")}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="referral-note">Note for the career office (optional)</Label>
            <Textarea
              id="referral-note"
              rows={3}
              placeholder="Who to contact, timing, what the team looks for…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              {...field("note")}
            />
            {error("note")}
          </div>
          <DialogFooter>
            <Button type="submit" className="rounded-full" loading={busy} loadingText="Sending…">
              Send referral
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
