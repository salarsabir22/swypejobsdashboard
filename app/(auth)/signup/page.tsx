"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft, Check } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { googleStartUrl, usesLocalGoogle } from "@/lib/auth-sites"
import { provisionUniversityAccount } from "@/lib/campus/provision"
import { applySignupRole } from "@/lib/profile/completeness"
import { UniversityPicker } from "@/components/profile/UniversityPicker"
import { IOBM_SELF_STAFF_ROLES } from "@/lib/sso/iobm"
import { cn } from "@/lib/utils"
import { LEGAL_VERSION, PRIVACY_URL, TERMS_URL } from "@/lib/legal"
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
    4: { score: 4, label: "Strong", color: "bg-neutral-1000" },
  }
  return map[score as keyof typeof map]
}

type SignupRole = "student" | "recruiter" | "university"
type PickedRole = SignupRole | "alumni"

const STAFF_ROLES = IOBM_SELF_STAFF_ROLES

const ROLE_INFO: Record<PickedRole, { label: string; description: string }> = {
  student: {
    label: "Student",
    description: "Browse roles, swipe, apply, and track applications.",
  },
  alumni: {
    label: "Alumni",
    description: "Find roles for graduates and stay in touch with your campus.",
  },
  recruiter: {
    label: "Employer",
    description: "Post jobs for free and shortlist candidates. Account review may apply.",
  },
  university: {
    label: "Career office",
    description: "Approvals, curated jobs, partnerships, and campus reports.",
  },
}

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

  const strength = getPasswordStrength(password)

  useEffect(() => {
    const picked = new URLSearchParams(window.location.search).get("role")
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
          terms_version: LEGAL_VERSION,
          privacy_version: LEGAL_VERSION,
          legal_accepted_at: new Date().toISOString(),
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
      window.location.href = applied === "recruiter" || applied === "student" ? "/onboarding" : "/campus"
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
    return (
      <div>
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 mb-4 h-9 rounded-full px-3 text-muted-foreground"
          onClick={() => setVerifyMode(false)}
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <div className="mb-6">
          <h1 className="text-[clamp(2rem,4vw,2.6rem)] font-semibold leading-[1.02] tracking-[-0.045em]">Check your inbox</h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            We sent a confirmation link to <span className="font-medium text-foreground">{email}</span>
          </p>
        </div>
        <div>
          <div className="mb-5 rounded-xl border border-border bg-muted/50 p-3.5 text-left">
            <p className="mb-2 text-sm font-medium text-foreground">Next steps</p>
            <ol className="list-inside list-decimal space-y-1">
              <li className="text-xs text-muted-foreground">Open the email from swypejobs</li>
              <li className="text-xs text-muted-foreground">Click &quot;Confirm your email&quot;</li>
              <li className="text-xs text-muted-foreground">
                {role === "university" ? "Sign in to open your career office" : "Complete your profile"}
              </li>
            </ol>
          </div>
          <p className="text-center text-xs text-muted-foreground">
            Didn&apos;t receive it? Check spam or{" "}
            <Button variant="link" className="h-auto p-0 text-xs" onClick={() => setVerifyMode(false)}>
              try again
            </Button>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-[clamp(2rem,4vw,2.6rem)] font-semibold leading-[1.02] tracking-[-0.045em]">Create your account</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">
          Free, and it takes under a minute
        </p>
      </div>
      <div>
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 mb-3 h-9 rounded-full px-3 text-muted-foreground"
          asChild
        >
          <Link href="/login">
            <ArrowLeft className="h-4 w-4" />
            Back to sign in
          </Link>
        </Button>
        <div className="mb-5">
          <p className="mb-2 text-sm font-medium text-foreground">I am joining as…</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(["student", "alumni", "recruiter"] as PickedRole[]).map((r) => {
              const { label, description } = ROLE_INFO[r]
              const active = r === "alumni" ? alumniIntent : role === r && !alumniIntent
              return (
                <Button
                  key={r}
                  type="button"
                  variant="outline"
                  aria-pressed={active}
                  onClick={() => pickRole(r)}
                  className={cn(
                    "relative h-auto whitespace-normal rounded-2xl px-3.5 py-3 text-left",
                    active
                      ? "border-2 border-primary bg-secondary hover:bg-secondary"
                      : "border-border bg-white hover:border-primary/60 hover:bg-secondary"
                  )}
                >
                  {active ? (
                    <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" aria-hidden />
                    </span>
                  ) : null}
                  <span className="flex flex-col items-start gap-1.5 pr-6">
                    <span className={cn("text-[13px] font-semibold tracking-[-0.02em]", active ? "text-primary" : "text-foreground")}>
                      {label}
                    </span>
                    <span className="text-[11px] font-normal leading-snug text-muted-foreground">{description}</span>
                  </span>
                </Button>
              )
            })}
          </div>
          <p className={cn("mt-3 text-xs text-muted-foreground", careerOfficeNote && "rounded-xl bg-secondary p-3 text-foreground")}>
            Career office staff don&apos;t sign up here. Your CDC director sends you an invite, or you sign in with your campus
            account on your university&apos;s page.
          </p>
        </div>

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
          className="mb-4 h-12 w-full border border-[#14102e]/30 bg-white font-semibold hover:bg-secondary"
          onClick={handleGoogleSignup}
          disabled={loading}
          loading={googleLoading}
          loadingText="Connecting…"
        >
          <GoogleIcon />
          Continue with Google as {ROLE_INFO[alumniIntent ? "alumni" : role].label.toLowerCase()}
        </Button>

        <div className="relative mb-4 flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-[12px] text-muted-foreground">or</span>
          <Separator className="flex-1" />
        </div>

        <form onSubmit={handleSignup} noValidate className="space-y-4 [&_input]:h-12 [&_input]:rounded-full [&_input]:border-input [&_input]:bg-white [&_input]:px-5 [&_input]:text-[15px] [&_input]:focus-visible:border-primary [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-primary/15 [&_input]:focus-visible:ring-offset-0">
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
                  <SelectTrigger id="signup-staff-role" className="h-12 px-5">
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
            <Label htmlFor="signup-email">Email address <span className="text-destructive" aria-hidden>*</span></Label>
            <Input
              id="signup-email"
              type="email"
              placeholder="you@example.com"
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

          <Button
            type="submit"
            className="h-12 w-full text-[15px] font-semibold"
            loading={loading}
            loadingText="Creating account…"
          >
            Create account
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-primary transition-colors hover:opacity-80">
            Sign in
          </Link>
        </p>
        <p className="mt-4 text-center text-[10px] text-muted-foreground">
          By signing up you agree to our{" "}
          <a href={TERMS_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
            Terms
          </a>{" "}
          and{" "}
          <a href={PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
            Privacy Policy
          </a>
        </p>
      </div>
    </div>
  )
}
