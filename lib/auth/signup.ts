/**
 * Signup helpers shared by the signup page, the OTP screens and /auth/finish:
 * Terms/Privacy consent (DEV-61), the employer plan choice (DEV-58) and email codes (DEV-64/65).
 * Everything except the two localStorage helpers is pure and unit-tested.
 */

import type { SupabaseClient } from "@supabase/supabase-js"
import { LEGAL_VERSION } from "@/lib/legal"

// ── Terms of Service / Privacy Policy consent ─────────────────────────────────────────────

export const TERMS_REQUIRED_MESSAGE = "Please agree to the Terms of Service and Privacy Policy to continue."

/** Null when the box is ticked, otherwise the message to show under it. */
export function termsConsentError(accepted: boolean): string | null {
  return accepted ? null : TERMS_REQUIRED_MESSAGE
}

export type ConsentMetadata = {
  terms_accepted_at: string
  terms_version: string
  privacy_version: string
  /** Older key, kept so existing reports keep working. */
  legal_accepted_at: string
}

/** What gets written to user_metadata when someone ticks the box. */
export function consentMetadata(now: Date = new Date(), version: string = LEGAL_VERSION): ConsentMetadata {
  const at = now.toISOString()
  return { terms_accepted_at: at, terms_version: version, privacy_version: version, legal_accepted_at: at }
}

/** True when the stored consent covers the current policy version. */
export function hasCurrentConsent(meta: Record<string, unknown> | null | undefined, version: string = LEGAL_VERSION): boolean {
  if (!meta) return false
  const at = meta.terms_accepted_at ?? meta.legal_accepted_at
  return typeof at === "string" && at.length > 0 && meta.terms_version === version
}

// ── Employer plan choice ─────────────────────────────────────────────────────────────────

export type PlanIntent = "free" | "pro"

export function parsePlanIntent(raw: string | null | undefined): PlanIntent | null {
  const value = (raw ?? "").trim().toLowerCase()
  if (value === "free") return "free"
  if (value === "pro" || value === "paid") return "pro"
  return null
}

/** Where a Pro employer pays (the checkout page is owned by the plans work; no payment SDK here). */
export const PRO_CHECKOUT_PATH = "/checkout?plan=pro"

/** Where to land right after the account exists: Pro employers go to checkout, others use the default. */
export function postSignupNext(role: string | null | undefined, planIntent: unknown): string | null {
  return role === "recruiter" && parsePlanIntent(typeof planIntent === "string" ? planIntent : null) === "pro"
    ? PRO_CHECKOUT_PATH
    : null
}

/** After onboarding, Pro employers go to checkout; everyone else to their usual home. */
export function employerHomeAfterOnboarding(planIntent: unknown, fallback: string): string {
  return parsePlanIntent(typeof planIntent === "string" ? planIntent : null) === "pro" ? PRO_CHECKOUT_PATH : fallback
}

// ── Email one-time codes ─────────────────────────────────────────────────────────────────

/** Supabase sends 6 digits by default; projects can raise it to 8. */
export const OTP_MIN_LENGTH = 6
export const OTP_MAX_LENGTH = 8
/** Supabase allows one email per address every 60 seconds by default. */
export const OTP_RESEND_SECONDS = 60

/** Keep digits only, capped at the longest code Supabase can send. */
export function normalizeOtp(input: string): string {
  return input.replace(/\D/g, "").slice(0, OTP_MAX_LENGTH)
}

export function isCompleteOtp(code: string): boolean {
  return /^\d+$/.test(code) && code.length >= OTP_MIN_LENGTH && code.length <= OTP_MAX_LENGTH
}

/** Friendly copy for the errors Supabase returns from verifyOtp / resend / signInWithOtp. */
export function otpErrorMessage(error: { message?: string; status?: number; code?: string } | null | undefined): string {
  if (!error) return "Something went wrong. Please try again."
  const message = (error.message ?? "").toLowerCase()
  const code = (error.code ?? "").toLowerCase()
  if (error.status === 429 || code.includes("rate_limit") || message.includes("rate limit") || /only request this after/.test(message)) {
    const seconds = message.match(/after (\d+) seconds?/)?.[1]
    return seconds
      ? `Too many codes requested. Wait ${seconds} seconds, then try again.`
      : "Too many codes requested. Wait a minute, then try again."
  }
  if (code === "otp_expired" || message.includes("expired") || message.includes("invalid")) {
    return "That code is wrong or has expired. Check the latest email or send a new code."
  }
  if (code === "otp_disabled" || message.includes("signups not allowed") || message.includes("user not found")) {
    return "We couldn't find an account for that email. Check the address or create an account."
  }
  return error.message || "Something went wrong. Please try again."
}

// ── Signup details that must survive a Google round trip ─────────────────────────────────
// Google OAuth drops custom signUp metadata, so the signup page parks consent and plan choice
// in localStorage and /auth/finish writes them to user_metadata once the session exists.

const PENDING_KEY = "pending_signup_meta"

export type PendingSignupMeta = Partial<ConsentMetadata> & { plan_intent?: PlanIntent }

export function storePendingSignupMeta(meta: PendingSignupMeta) {
  if (typeof window === "undefined") return
  localStorage.setItem(PENDING_KEY, JSON.stringify(meta))
}

/**
 * Never throws; a failed write only loses the record, not the sign-in.
 * Returns the plan the person chose at signup (pending or already stored), if any.
 */
export async function applyPendingSignupMeta(
  supabase: SupabaseClient,
  existing: Record<string, unknown> | null | undefined,
): Promise<PlanIntent | null> {
  const stored = parsePlanIntent(typeof existing?.plan_intent === "string" ? existing.plan_intent : null)
  if (typeof window === "undefined") return stored
  const raw = localStorage.getItem(PENDING_KEY)
  localStorage.removeItem(PENDING_KEY)
  if (!raw) return stored
  try {
    const { plan_intent, ...consent } = JSON.parse(raw) as PendingSignupMeta
    const update: Record<string, unknown> = {}
    if (consent.terms_accepted_at && !hasCurrentConsent(existing)) Object.assign(update, consent)
    if (plan_intent && !existing?.plan_intent) update.plan_intent = plan_intent
    if (Object.keys(update).length) await supabase.auth.updateUser({ data: update })
    return stored ?? plan_intent ?? null
  } catch {
    // Ignore: malformed storage or a network blip.
    return stored
  }
}
