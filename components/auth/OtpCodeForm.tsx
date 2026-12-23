"use client"

import { useEffect, useState } from "react"
import { ArrowLeft } from "lucide-react"
import { isCompleteOtp, normalizeOtp, OTP_MAX_LENGTH, OTP_RESEND_SECONDS } from "@/lib/auth/signup"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type Props = {
  email: string
  title: string
  description?: string
  submitLabel?: string
  /** Resolve to an error message, or null on success (the caller then navigates away). */
  onVerify: (code: string) => Promise<string | null>
  /** Resolve to an error message, or null when a new code was sent. */
  onResend: () => Promise<string | null>
  onBack: () => void
}

/** Enter the one-time code from the email (DEV-64 signup, DEV-65 sign-in). */
export function OtpCodeForm({ email, title, description, submitLabel = "Verify", onVerify, onResend, onBack }: Props) {
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  // A code was just sent, so start on cooldown.
  const [cooldown, setCooldown] = useState(OTP_RESEND_SECONDS)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNotice(null)
    if (!isCompleteOtp(code)) {
      setError("Enter the code from the email.")
      return
    }
    setVerifying(true)
    setError(null)
    const failed = await onVerify(code)
    if (failed) {
      setError(failed)
      setVerifying(false)
    }
  }

  const resend = async () => {
    setResending(true)
    setError(null)
    setNotice(null)
    const failed = await onResend()
    setResending(false)
    if (failed) {
      setError(failed)
      return
    }
    setCode("")
    setNotice(`A new code is on its way to ${email}.`)
    setCooldown(OTP_RESEND_SECONDS)
  }

  return (
    <div>
      <Button type="button" variant="ghost" className="-ml-3 mb-4 h-9 rounded-full px-3 text-muted-foreground" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>
      <h1 className="font-display text-[2.125rem] font-bold leading-[1.05] tracking-[-0.035em]">{title}</h1>
      <p className="mt-3 text-sm text-sj-muted">
        {description ?? "We emailed a code to"} <span className="font-medium text-sj-ink">{email}</span>. It expires soon, so
        enter it now.
      </p>

      {error ? (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {notice ? (
        <Alert className="mt-6">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="otp-code" className="text-sm font-semibold">
            Verification code
          </Label>
          <Input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={OTP_MAX_LENGTH}
            placeholder="123456"
            value={code}
            onChange={(e) => {
              setCode(normalizeOtp(e.target.value))
              setError(null)
            }}
            className="h-12 rounded-[12px] px-4 text-center font-mono text-xl tracking-[0.4em]"
          />
        </div>
        <Button type="submit" className="h-11 w-full rounded-full text-sm font-bold" loading={verifying} loadingText="Checking…">
          {submitLabel}
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-sj-muted">
        Didn&apos;t get it? Check spam, or{" "}
        {cooldown > 0 ? (
          <span>send a new code in {cooldown}s</span>
        ) : (
          <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={resend} disabled={resending}>
            {resending ? "Sending…" : "send a new code"}
          </Button>
        )}
        .
      </p>
    </div>
  )
}
