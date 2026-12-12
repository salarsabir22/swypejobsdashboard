"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { UserPlus } from "lucide-react"
import { IOBM_SELF_STAFF_ROLES } from "@/lib/sso/iobm"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** Super Admin: invite a colleague to the CDC console with a starting role (QA FEAT-3). */
export function StaffInviteButton() {
  const { toast } = useToast()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [staffRole, setStaffRole] = useState("advisor")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)

  const reset = () => {
    setEmail("")
    setName("")
    setStaffRole("advisor")
    setError(null)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!email.trim()) {
      setError({ field: "email", message: "Enter their campus email." })
      return
    }
    setBusy(true)
    setError(null)
    const res = await fetch("/api/campus/staff-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, name, staffRole }),
    })
    const body = (await res.json().catch(() => null)) as { error?: string; field?: string; invited?: boolean } | null
    setBusy(false)
    if (!res.ok) {
      setError({ field: body?.field, message: body?.error || "The invite couldn’t be sent." })
      return
    }
    toast({
      title: body?.invited ? "Invite sent" : "Added to staff",
      description: body?.invited
        ? `${email} will get an email to set a password.`
        : `${email} already had an account and can open the CDC console now.`,
    })
    setOpen(false)
    reset()
    router.refresh()
  }

  return (
    <>
      <Button type="button" size="sm" className="rounded-full" onClick={() => setOpen(true)}>
        <UserPlus className="size-4" strokeWidth={1.75} />
        Invite staff
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return
          setOpen(next)
          if (!next) reset()
        }}
      >
        <DialogContent>
          <form onSubmit={submit} noValidate className="space-y-4">
            <DialogHeader>
              <DialogTitle>Invite staff</DialogTitle>
              <DialogDescription>
                They get an email to set a password, then open the CDC console with the role you pick. You can change
                their switches afterwards.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="staff-invite-email">Campus email</Label>
              <Input
                id="staff-invite-email"
                type="email"
                autoComplete="off"
                placeholder="name@iobm.edu.pk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={error?.field === "email" || undefined}
                aria-describedby={error?.field === "email" ? "staff-invite-error" : undefined}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staff-invite-name">Name (optional)</Label>
              <Input
                id="staff-invite-name"
                placeholder="Omar Siddiqui"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="staff-invite-role">Role</Label>
              <select
                id="staff-invite-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {IOBM_SELF_STAFF_ROLES.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                {IOBM_SELF_STAFF_ROLES.find((role) => role.id === staffRole)?.description}
              </p>
            </div>
            {error ? (
              <p id="staff-invite-error" role="alert" className="text-sm text-destructive">
                {error.message}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={busy}>
                Send invite
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
