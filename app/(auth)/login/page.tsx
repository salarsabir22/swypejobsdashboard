"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { googleStartUrl, usesLocalGoogle } from "@/lib/auth-sites"
import { Eye, EyeOff } from "lucide-react"
import { safeInternalPath } from "@/lib/utils"
import {
  clearSignupIntent,
  isStudentOnboardingComplete,
  isRecruiterOnboardingComplete,
  postAuthRedirect,
  resolveAppRole,
  STUDENT_ONBOARDING_SELECT,
  RECRUITER_ONBOARDING_SELECT,
} from "@/lib/profile/completeness"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import { OtpCodeForm } from "@/components/auth/OtpCodeForm"
import { otpErrorMessage } from "@/lib/auth/signup"

const GoogleIcon = () => (
  <svg className="h-4 w-4" viewBox="0 0 24 24">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
)

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
  const [success, setSuccess] = useState(false)
  // DEV-65: sign in with a one-time code emailed to any account type.
  const [codeSending, setCodeSending] = useState(false)
  const [codeSent, setCodeSent] = useState(false)

  // Show ?error= from a failed redirect once on mount.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("error")
    if (!raw) return
    const decoded = decodeURIComponent(raw.replace(/\+/g, " "))
    if (decoded === "auth_callback_error") {
      setError("Google sign-in did not complete. Check that Google is enabled in Supabase and try again.")
      return
    }
    setError(decoded)
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  const validate = () => {
    const errs: { email?: string; password?: string } = {}
    if (!email) errs.email = "Email is required"
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "Enter a valid email address"
    if (!password) errs.password = "Password is required"
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!validate()) return
    setLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setLoading(false)
      if (error.message.includes("Invalid login")) setError("Incorrect email or password. Please try again.")
      else if (error.message.includes("Email not confirmed")) setError("Please verify your email before signing in. Check your inbox.")
      else setError(error.message)
      return
    }
    setSuccess(true)
    clearSignupIntent()
    const next = safeInternalPath(new URLSearchParams(window.location.search).get("next"))
    // The session is already set. If the lookups below stall, go anyway: /dashboard sends each
    // role to its home and the app layout still enforces onboarding.
    const fallback = window.setTimeout(() => {
      window.location.href = next || "/dashboard"
    }, 8000)
    // One round trip for all three rows, then decide where to go.
    const [{ data: profile }, { data: student }, { data: recruiter }] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle(),
      supabase.from("student_profiles").select(STUDENT_ONBOARDING_SELECT).eq("id", data.user.id).maybeSingle(),
      supabase.from("recruiter_profiles").select(RECRUITER_ONBOARDING_SELECT).eq("id", data.user.id).maybeSingle(),
    ])
    const role = await resolveAppRole(supabase, data.user.id, {
      profileRole: profile?.role,
      metaRole: typeof data.user.user_metadata?.role === "string" ? data.user.user_metadata.role : null,
    })
    const studentReady = role === "student" && isStudentOnboardingComplete(student)
    const recruiterReady = role === "recruiter" && isRecruiterOnboardingComplete(recruiter)
    window.clearTimeout(fallback)
    window.location.href = postAuthRedirect({
      role,
      studentReady,
      recruiterReady,
      next,
    })
  }

  const sendSignInCode = async () => {
    const supabase = createClient()
    // shouldCreateUser: false, so a typo can't create an account that skipped signup and the Terms.
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } })
    return error ? otpErrorMessage(error) : null
  }

  const handleEmailCode = async () => {
    setError(null)
    if (!email) {
      setFieldErrors({ email: "Enter your email to get a code" })
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldErrors({ email: "Enter a valid email address" })
      return
    }
    setFieldErrors({})
    setCodeSending(true)
    const failed = await sendSignInCode()
    setCodeSending(false)
    if (failed) {
      setError(failed)
      return
    }
    setCodeSent(true)
  }

  const handleGoogleLogin = async () => {
    setError(null)
    setGoogleLoading(true)
    clearSignupIntent()
    const nextPath = safeInternalPath(new URLSearchParams(window.location.search).get("next"))
    if (!usesLocalGoogle(window.location.origin)) {
      window.location.href = googleStartUrl(window.location.origin, { next: nextPath })
      return
    }
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback${
          nextPath ? `?next=${encodeURIComponent(nextPath)}` : ""
        }`,
      },
    })
    if (error) {
      setError(error.message || "Google sign-in failed. Please try again.")
      setGoogleLoading(false)
    }
  }

  const inputClass =
    "h-11 rounded-[12px] border-sj-line-2 bg-white px-4 text-sm"

  if (codeSent) {
    return (
      <OtpCodeForm
        email={email.trim()}
        title="Enter your code"
        description="We emailed a sign-in code to"
        submitLabel="Log in"
        onBack={() => setCodeSent(false)}
        onResend={sendSignInCode}
        onVerify={async (token) => {
          const supabase = createClient()
          const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: "email" })
          if (error) return otpErrorMessage(error)
          clearSignupIntent()
          // /auth/finish routes every role (student, employer, career office, admin) to its home.
          const next = safeInternalPath(new URLSearchParams(window.location.search).get("next"))
          window.location.href = next ? `/auth/finish?next=${encodeURIComponent(next)}` : "/auth/finish"
          return null
        }}
      />
    )
  }

  return (
    <div>
      <h1 className="font-display text-[2.125rem] font-bold leading-[1.05] tracking-[-0.035em]">Welcome back</h1>
      <p className="mt-3 text-base text-sj-muted">
        New here?{" "}
        <Link href="/signup" className="font-semibold text-sj-ink underline underline-offset-2">
          Create an account
        </Link>
      </p>

      {error && (
        <Alert variant="destructive" className="mt-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert className="mt-6 border-[var(--lp-mint-ink)]/40 bg-[#E3F5EC]">
          <AlertDescription>Signed in. Redirecting…</AlertDescription>
        </Alert>
      )}

      <Button
        type="button"
        variant="outline"
        className="mt-6 h-11 w-full rounded-full text-sm"
        onClick={handleGoogleLogin}
        disabled={loading}
        loading={googleLoading}
        loadingText="Connecting…"
      >
        <GoogleIcon />
        Continue with Google
      </Button>

      <div className="relative my-6 flex items-center gap-3">
        <Separator className="flex-1" />
        <span className="text-[0.8125rem] text-sj-muted">or use email</span>
        <Separator className="flex-1" />
      </div>

      <form onSubmit={handleLogin} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="login-email" className="text-sm font-semibold">Email</Label>
          <Input
            id="login-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setFieldErrors(p => ({ ...p, email: undefined })); setError(null) }}
            autoComplete="email"
            className={`${inputClass} ${fieldErrors.email ? "border-destructive" : ""}`}
          />
          {fieldErrors.email && (
            <p className="mt-1 pl-1 text-xs text-destructive">{fieldErrors.email}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="login-password" className="text-sm font-semibold">Password</Label>
            <Link href="/forgot-password" className="text-[0.8125rem] font-medium text-sj-muted underline underline-offset-2 hover:text-sj-ink">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setFieldErrors(p => ({ ...p, password: undefined })); setError(null) }}
              autoComplete="current-password"
              className={`${inputClass} pr-12 ${fieldErrors.password ? "border-destructive" : ""}`}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-1.5 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full text-muted-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
          {fieldErrors.password && (
            <p className="mt-1 pl-1 text-xs text-destructive">{fieldErrors.password}</p>
          )}
        </div>

        <Button
          type="submit"
          className="h-11 w-full rounded-full text-sm font-bold"
          loading={loading}
          disabled={success}
          loadingText="Signing in…"
        >
          Log in
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full rounded-full text-sm"
          onClick={handleEmailCode}
          disabled={loading || success}
          loading={codeSending}
          loadingText="Sending code…"
        >
          Email me a sign-in code
        </Button>
      </form>

      <p className="mt-6 text-sm text-sj-muted">
        Career center staff join by invite from their director.{" "}
        <Link href="/signup?role=university" className="font-semibold text-sj-ink underline underline-offset-2">
          Set up your career center
        </Link>
      </p>
      <p className="mt-2 text-sm text-sj-muted">
        Graduated already?{" "}
        <Link href="/signup?role=alumni" className="font-semibold text-sj-ink underline underline-offset-2">
          Join as alumni
        </Link>
      </p>
    </div>
  )
}
