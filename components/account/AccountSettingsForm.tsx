"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/lib/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Name and password, for every role. showProfile=false when AccountProfileCard shows the name instead. */
export function AccountSettingsForm({
  userId,
  email,
  initialName,
  showProfile = true,
}: {
  userId: string
  email: string
  initialName: string
  showProfile?: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [name, setName] = useState(initialName)
  const [savingName, setSavingName] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [savingPassword, setSavingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) return setNameError("Enter your full name.")
    setNameError(null)
    setSavingName(true)
    const { error } = await createClient().from("profiles").update({ full_name: trimmed }).eq("id", userId)
    setSavingName(false)
    if (error) return setNameError("Couldn’t save your name. Try again.")
    toast({ title: "Name saved" })
    router.refresh()
  }

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 8) return setPasswordError("Use at least 8 characters.")
    if (password !== confirm) return setPasswordError("The two passwords don’t match.")
    setPasswordError(null)
    setSavingPassword(true)
    const { error } = await createClient().auth.updateUser({ password })
    setSavingPassword(false)
    if (error) {
      return setPasswordError(
        /reauth|recent/i.test(error.message)
          ? "For security, sign out and back in, then change your password."
          : "Couldn’t change your password. Try again."
      )
    }
    setPassword("")
    setConfirm("")
    toast({ title: "Password changed" })
  }

  return (
    <div className="space-y-6">
      {showProfile ? (
        <Card>
          <CardHeader>
            <CardTitle className="font-heading text-lg">Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveName} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="account-email">Email</Label>
                <Input id="account-email" value={email} disabled />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="account-name">Full name</Label>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={nameError ? true : undefined}
                  autoComplete="name"
                  maxLength={120}
                />
                {nameError ? <p className="text-xs font-medium text-destructive" role="alert">{nameError}</p> : null}
              </div>
              <Button type="submit" className="rounded-full" loading={savingName}>
                Save name
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-lg">Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePassword} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="account-password">New password</Label>
              <Input id="account-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-password-confirm">Repeat new password</Label>
              <Input id="account-password-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
            </div>
            {passwordError ? <p className="text-xs font-medium text-destructive" role="alert">{passwordError}</p> : null}
            <Button type="submit" variant="outline" className="rounded-full" loading={savingPassword}>
              Change password
            </Button>
          </form>
          {/* DEV-65: every account type can sign in with a one-time email code. */}
          <p className="mt-4 border-t pt-4 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">Sign-in codes.</span> You can also log in without a password: choose
            &ldquo;Email me a sign-in code&rdquo; on the login page and we&apos;ll send a one-time code to{" "}
            <span className="font-medium text-foreground">{email || "your email"}</span>.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
