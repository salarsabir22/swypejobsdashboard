"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { googleStartUrl, usesLocalGoogle } from "@/lib/auth-sites"
import { provisionUniversityAccount } from "@/lib/campus/provision"
import { applySignupRole } from "@/lib/profile/completeness"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { IOBM_SELF_STAFF_ROLES } from "@/lib/sso/iobm"
import { cn } from "@/lib/utils"
import {
  consentMetadata,
  otpErrorMessage,
  parsePlanIntent,
  postSignupNext,
  storePendingSignupMeta,
  termsConsentError,
  type PlanIntent,
} from "@/lib/auth/signup"
import { OtpCodeForm } from "@/components/auth/OtpCodeForm"
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH, passwordError } from "@/lib/auth/password"
import { Eye, EyeOff } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"

const GoogleIcon = () => (
  <svg className="h-4 w-4" viewBox="0 0 24 24">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
)

type PasswordStrength = { score: 0 | 1 | 2 | 3 | 4; label: string; color: string }

function getPasswordStrength(pw: string): PasswordStrength {
  if (!pw) return { score: 0, label: "", color: "" }
  let score = 0
  if (pw.length >= 10) score++
  if (/[A-Z]/.test(pw)) score++
  if (/[0-9]/.test(pw)) score++
  if (/[^A-Za-z0-9]/.test(pw)) score++
  const map: Record<number, PasswordStrength> = {
    0: { score: 0, label: "", color: "" },
    1: { score: 1, label: "Weak", color: "bg-red-500" },
    2: { score: 2, label: "Fair", color: "bg-neutral-400" },
    3: { score: 3, label: "Good", color: "bg-primary" },
    4: { score: 4, label: "Strong", color: "bg-white0" },
  }
  return map[score as keyof typeof map]
}

type SignupRole = "student" | "recruiter" | "university"
type PickedRole = SignupRole | "alumni"

const STAFF_ROLES = IOBM_SELF_STAFF_ROLES

const PLAN_OPTIONS: { id: PlanIntent; label: string; price: string; description: string; points: string[] }[] = [
  {
    id: "free",
    label: "Free",
    price: "No card needed",
    description: "Post jobs and meet candidates.",
    points: ["Create your account now", "Upgrade any time"],
  },
  {
    id: "pro",
    label: "Pro",
    price: "Paid plan",
    description: "More reach and hiring tools.",
    points: ["Create your account", "Then finish checkout"],
  },
]

export default function SignupPage() {
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState<SignupRole>("student")
  const [alumniIntent, setAlumniIntent] = useState(false)
  const [university, setUniversity] = useState("")
  const [staffRole, setStaffRole] = useState<(typeof STAFF_ROLES)[number]["id"]>("faculty")
  const [careerOfficeNote, setCareerOfficeNote] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [verifyMode, setVerifyMode] = useState(false)
  // DEV-58: employers pick Free or Pro before anything else.
  const [plan, setPlan] = useState<PlanIntent | null>(null)
  // DEV-61: Terms of Service and Privacy Policy must be ticked before any signup.
  const [termsAccepted, setTermsAccepted] = useState(false)

  const strength = getPasswordStrength(password)

  // Read ?role= and ?plan= once on mount (not during render, which would break hydration).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const pickedPlan = parsePlanIntent(params.get("plan"))
    if (pickedPlan) setPlan(pickedPlan)
    const picked = params.get("role")
    if (picked === "alumni") {
      setRole("student")
      setAlumniIntent(true)
    } else if (picked === "student" || picked === "recruiter") {
      setRole(picked)
      setAlumniIntent(false)
    } else if (picked === "university") {
      // Career office accounts are invite-only; explain instead of offering a signup.
      setCareerOfficeNote(true)
    }
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  const choosePlan = (next: PlanIntent | null) => {
    setPlan(next)
    setError(null)
    const url = new URL(window.location.href)
    if (next) url.searchParams.set("plan", next)
    else url.searchParams.delete("plan")
    window.history.replaceState(null, "", url.toString())
  }

  const pickRole = (next: PickedRole) => {
    if (next === "alumni") {
      setRole("student")
      setAlumniIntent(true)
    } else {
      setRole(next)
      setAlumniIntent(false)
    }
    const url = new URL(window.location.href)
    url.searchParams.set("role", next)
    window.history.replaceState(null, "", url.toString())
  }

  const validate = () => {
    const errs: Record<string, string> = {}
    if (!fullName.trim()) errs.fullName = "Full name is required"
    else if (fullName.trim().length < 2) errs.fullName = "Name must be at least 2 characters"
    if (role === "university" && (!university.trim() || university === "Other (type your own)")) {
      errs.university = "Choose your university"
    }
    if (!email) errs.email = "Email is required"
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = "Enter a valid email address"
    const pwError = passwordError(password, email)
    if (pwError) errs.password = pwError
    const termsError = termsConsentError(termsAccepted)
    if (termsError) errs.terms = termsError
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const clearFieldError = (field: string) => {
    setFieldErrors(p => { const n = { ...p }; delete n[field]; return n })
    setError(null)
  }

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!validate()) return
    setLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
          role,
          // Consent record: which policy versions the person agreed to, and when.
          ...consentMetadata(),
          ...(role === "recruiter" && plan ? { plan_intent: plan } : {}),
          ...(role === "university" ? { university: university.trim(), staff_role: staffRole } : {}),
        },
      },
    })
    if (error) {
      setLoading(false)
      if (error.message.includes("already registered") || error.message.includes("already exists")) {
        setError("An account with this email already exists. Try signing in instead.")
      } else {
        setError(error.message)
      }
      return
    }
    if (data.session) {
      const userId = data.user!.id
      if (role === "university") {
        await supabase.auth.updateUser({
          data: { role: "university", university: university.trim(), staff_role: staffRole, full_name: fullName.trim() },
        })
        const saved = await provisionUniversityAccount({
          university: university.trim(),
          staffRole,
          fullName: fullName.trim(),
        })
        if (!saved.ok) {
          setError(saved.message)
          setLoading(false)
          return
        }
        window.location.href = "/campus"
        return
      }
      localStorage.setItem("pending_role", role)
      if (alumniIntent) localStorage.setItem("pending_alumni", "1")
      const applied = await applySignupRole(supabase, userId, role, {
        fullName: fullName.trim(),
      })
      if (alumniIntent) {
        await supabase.from("student_profiles").upsert({ id: userId, is_alumni: true }, { onConflict: "id" })
      }
      const { data: check } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle()
      if (check?.role !== applied) {
        await supabase.from("profiles").update({ role: applied }).eq("id", userId)
      }
      window.location.href =
        postSignupNext(applied, plan) ?? (applied === "recruiter" || applied === "student" ? "/onboarding" : "/campus")
    } else if (data.user) {
      // Email confirm required — keep role in metadata (already set) and pending for after verify.
      localStorage.setItem("pending_role", role)
      if (alumniIntent) localStorage.setItem("pending_alumni", "1")
      if (role === "university") {
        localStorage.setItem("pending_university", university.trim())
        localStorage.setItem("pending_staff_role", staffRole)
      }
      setVerifyMode(true)
      setLoading(false)
    }
  }

  const handleGoogleSignup = async () => {
    setError(null)
    const termsError = termsConsentError(termsAccepted)
    if (termsError) {
      setFieldErrors((prev) => ({ ...prev, terms: termsError }))
      setError(termsError)
      return
    }
    setGoogleLoading(true)
    if (role === "university" && (!university.trim() || university === "Other (type your own)")) {
      setFieldErrors((prev) => ({ ...prev, university: "Choose your university" }))
      setGoogleLoading(false)
      return
    }
    localStorage.setItem("pending_role", role)
    if (alumniIntent) localStorage.setItem("pending_alumni", "1")
    if (role === "university") {
      localStorage.setItem("pending_university", university.trim())
      localStorage.setItem("pending_staff_role", staffRole)
    }
    // Google drops signUp metadata; /auth/finish writes these once the session exists.
    storePendingSignupMeta({ ...consentMetadata(), ...(role === "recruiter" && plan ? { plan_intent: plan } : {}) })
    if (!usesLocalGoogle(window.location.origin)) {
      window.location.href = googleStartUrl(window.location.origin, {
        role,
        next: role === "university" ? "/campus" : undefined,
      })
      return
    }
    const supabase = createClient()
    const callback = new URL("/auth/callback", window.location.origin)
    callback.searchParams.set("role", role)
    if (role === "university") {
      callback.searchParams.set("portal", "university")
      callback.searchParams.set("next", "/campus")
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    })
    if (error) {
      localStorage.removeItem("pending_role")
      setError("Google signup failed. Please try again.")
      setGoogleLoading(false)
    }
  }

  if (verifyMode) {
    const supabase = createClient()
    return (
      <OtpCodeForm
        email={email}
        title="Check your inbox"
        description="Enter the code we emailed to"
        submitLabel="Verify and continue"
        onBack={() => setVerifyMode(false)}
        onVerify={async (token) => {
          const { error } = await supabase.auth.verifyOtp({ email, token, type: "signup" })
          if (error) return otpErrorMessage(error)
          // /auth/finish applies the pending role (student, recruiter, career office) and routes on;
          // it sends Pro employers to checkout (plan_intent is in user_metadata from signUp).
          window.location.href = "/auth/finish"
          return null
        }}
        onResend={async () => {
          const { error } = await supabase.auth.resend({ type: "signup", email })
          return error ? otpErrorMessage(error) : null
        }}
      />
    )
  }

  const needsPlan = role === "recruiter" && !plan

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-[2.125rem] font-bold leading-[1.05] tracking-[-0.035em]">Create your account</h1>
        <p className="mt-3 text-base text-sj-muted">
          Already have one?{" "}
          <Link href="/login" className="font-semibold text-sj-ink underline underline-offset-2">
            Log in
          </Link>
        </p>
      </div>
      <div>
        <div className="mb-5">
          <div role="radiogroup" aria-label="I want to" className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: "student", label: "Find a job", description: "Students, graduates and career starters" },
                { id: "recruiter", label: "Hire talent", description: "Recruiters and hiring managers" },
              ] as { id: PickedRole; label: string; description: string }[]
            ).map((option) => {
              const active = option.id === "recruiter" ? role === "recruiter" : role === "student"
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => pickRole(option.id === "student" && alumniIntent ? "alumni" : option.id)}
                  className={cn(
                    "flex flex-col gap-1 rounded-[14px] p-4 text-left text-sj-ink transition-colors",
                    active ? "border-2 border-sj-violet bg-sj-lav-2" : "border border-sj-line-2 bg-white hover:border-sj-ink"
                  )}
                >
                  <span className="text-base font-bold">{option.label}</span>
                  <span className="text-[0.8125rem] text-sj-muted">{option.description}</span>
                </button>
              )
            })}
          </div>
          {role === "student" ? (
            <label className="mt-3 flex items-center gap-2 text-sm text-sj-ink-2">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#6D4AFF]"
                checked={alumniIntent}
                onChange={(e) => pickRole(e.target.checked ? "alumni" : "student")}
              />
              I have already graduated (join as alumni)
            </label>
          ) : null}
          <p className={cn("mt-3 text-sm text-sj-muted", careerOfficeNote && "rounded-xl bg-sj-lav-2 p-3 text-sj-ink")}>
            Career office staff don&apos;t sign up here. Your CDC director sends you an invite, or you sign in with your campus
            account on your university&apos;s page.
          </p>
        </div>

        {needsPlan ? (
          <div className="mb-2">
            <h2 className="text-base font-bold text-sj-ink">Choose your plan first</h2>
            <p className="mt-1 text-sm text-sj-muted">You can change plans later.</p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PLAN_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => choosePlan(option.id)}
                  className="flex flex-col gap-1 rounded-[14px] border border-sj-line-2 bg-white p-4 text-left text-sj-ink transition-colors hover:border-sj-ink"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-base font-bold">{option.label}</span>
                    <span className="text-xs font-semibold text-sj-muted">{option.price}</span>
                  </span>
                  <span className="text-[0.8125rem] text-sj-muted">{option.description}</span>
                  <ul className="mt-2 space-y-1">
                    {option.points.map((point) => (
                      <li key={point} className="flex items-center gap-1.5 text-[0.8125rem] text-sj-ink-2">
                        <Check className="h-3.5 w-3.5 text-sj-violet" aria-hidden />
                        {point}
                      </li>
                    ))}
                  </ul>
                </button>
              ))}
            </div>
            <p className="mt-3 text-[0.8125rem] text-sj-muted">
              Compare plans on the{" "}
              <Link href="/pricing" className="font-medium text-sj-ink underline underline-offset-2">
                pricing page
              </Link>
              .
            </p>
          </div>
        ) : (
        <>
        {role === "recruiter" && plan ? (
          <div className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-sj-lav-2 p-3 text-sm text-sj-ink">
            <span>
              <span className="font-semibold">{plan === "pro" ? "Pro plan" : "Free plan"}.</span>{" "}
              {plan === "pro"
                ? "Create and verify your account, then you'll go to checkout."
                : "No payment needed."}
            </span>
            <Button type="button" variant="link" className="h-auto shrink-0 p-0 text-sm" onClick={() => choosePlan(null)}>
              Change
            </Button>
          </div>
        ) : null}

        {error && (
          <Alert variant="destructive" className="mb-5">
            <AlertDescription>
              {error}
              {error.includes("already exists") && (
                <Link href="/login" className="mt-1 inline-block text-xs text-primary hover:underline">
                  Go to sign in →
                </Link>
              )}
            </AlertDescription>
          </Alert>
        )}

        <Button
          type="button"
          variant="outline"
          className="mb-4 h-11 w-full rounded-full text-sm"
          onClick={handleGoogleSignup}
          disabled={loading}
          loading={googleLoading}
          loadingText="Connecting…"
        >
          <GoogleIcon />
          Continue with Google
        </Button>

        <div className="relative mb-4 flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-[0.8125rem] text-sj-muted">or use email</span>
          <Separator className="flex-1" />
        </div>

        <form onSubmit={handleSignup} noValidate className="space-y-4 [&_input]:h-11 [&_input]:rounded-[12px] [&_input]:px-4 [&_input]:text-sm [&_label]:text-sm [&_label]:font-semibold">
          <div className="space-y-1.5">
            <Label htmlFor="signup-name">Full name <span className="text-destructive" aria-hidden>*</span></Label>
            <Input
              id="signup-name"
              placeholder="Ayesha Khan"
              value={fullName}
              onChange={(e) => { setFullName(e.target.value); clearFieldError("fullName") }}
              autoComplete="name"
              className={fieldErrors.fullName ? "border-destructive" : ""}
            />
            {fieldErrors.fullName && (
              <p className="pl-0.5 text-xs text-destructive">{fieldErrors.fullName}</p>
            )}
          </div>

          {role === "university" ? (
            <>
              <div className="space-y-1.5">
                <Label>University</Label>
                <UniversityPicker value={university} onChange={setUniversity} />
                {fieldErrors.university ? <p className="text-xs text-destructive">{fieldErrors.university}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="signup-staff-role">Role at the office</Label>
                <Select value={staffRole} onValueChange={(value) => setStaffRole(value as (typeof STAFF_ROLES)[number]["id"])}>
                  <SelectTrigger id="signup-staff-role" className="h-11 px-4">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAFF_ROLES.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="signup-email">{role === "recruiter" ? "Work email" : "Email"} <span className="text-destructive" aria-hidden>*</span></Label>
            <Input
              id="signup-email"
              type="email"
              placeholder={role === "recruiter" ? "name@company.com" : "you@example.com"}
              value={email}
              onChange={(e) => { setEmail(e.target.value); clearFieldError("email") }}
              autoComplete="email"
              className={fieldErrors.email ? "border-destructive" : ""}
            />
            {fieldErrors.email && (
              <p className="pl-0.5 text-xs text-destructive">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="signup-password">Password <span className="text-destructive" aria-hidden>*</span></Label>
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
                value={password}
                onFocus={() => setShowPassword(true)}
                onBlur={() => setShowPassword(false)}
                onChange={(e) => { setPassword(e.target.value); clearFieldError("password") }}
                autoComplete="new-password"
                className={`pr-11 ${fieldErrors.password ? "border-destructive" : ""}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
            {password.length === 0 && !fieldErrors.password ? (
              <p className="pl-0.5 text-[11px] text-muted-foreground">{PASSWORD_HINT}</p>
            ) : null}
            {password.length > 0 && (
              <div className="space-y-1">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className={cn("h-1 flex-1 rounded-full transition-all duration-300", i <= strength.score ? strength.color : "bg-muted")} />
                  ))}
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {strength.score < 3 && PASSWORD_HINT}
                  {strength.score >= 3 && (
                    <span className="text-foreground/80">{strength.label} password</span>
                  )}
                </p>
              </div>
            )}
            {fieldErrors.password && (
              <p className="pl-0.5 text-xs text-destructive">{fieldErrors.password}</p>
            )}
          </div>

          {role === "recruiter" && (
            <Alert>
              <AlertDescription>
                Recruiter accounts are reviewed before you can post jobs.
              </AlertDescription>
            </Alert>
          )}

          {/* Next to the button, so it's read at the moment of signing up (tester feedback, Dec 16). Also gates Google. */}
          <div className="space-y-1">
            <label className="flex items-start gap-2.5 text-sm leading-5 text-sj-ink-2">
              <input
                id="signup-terms"
                type="checkbox"
                className="mt-0.5 h-4! w-4! shrink-0 rounded-none! px-0! accent-[#6D4AFF]"
                checked={termsAccepted}
                onChange={(e) => { setTermsAccepted(e.target.checked); clearFieldError("terms") }}
                aria-invalid={Boolean(fieldErrors.terms)}
                aria-describedby={fieldErrors.terms ? "signup-terms-error" : undefined}
              />
              <span>
                I agree to the{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="font-medium text-sj-ink underline underline-offset-2">
                  Terms of Service
                </a>{" "}
                and{" "}
                <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-medium text-sj-ink underline underline-offset-2">
                  Privacy Policy
                </a>
                .
              </span>
            </label>
            {fieldErrors.terms ? (
              <p id="signup-terms-error" className="pl-0.5 text-xs text-destructive">{fieldErrors.terms}</p>
            ) : null}
          </div>

          <Button
            type="submit"
            className="h-11 w-full rounded-full text-sm font-bold"
            loading={loading}
            loadingText="Creating account…"
          >
            {role === "recruiter" ? "Create employer account" : "Create my profile"}
          </Button>
        </form>
        </>
        )}
      </div>
    </div>
  )
}
