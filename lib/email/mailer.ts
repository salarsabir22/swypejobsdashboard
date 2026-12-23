/**
 * Outbound email transport. Server-only.
 *
 * Provider is picked from env, first match wins:
 *   - BREVO_API_KEY (+ sender)      → Brevo transactional API (lib/email/brevo.ts)
 *   - RESEND_API_KEY                → Resend HTTP API
 *   - SMTP_USER + SMTP_PASS (+HOST) → SMTP via nodemailer (Gmail defaults)
 * If neither is set, sends are skipped (returns ok:false, skipped:true) so the app
 * works in dev without email.
 */

import nodemailer from "nodemailer"
import { brevoConfigured, sendWithBrevo } from "@/lib/email/brevo"

export type MailMessage = {
  to: string
  subject: string
  html: string
  text: string
}

export type MailResult = { ok: true; id?: string } | { ok: false; skipped?: boolean; error: string }

export function mailFrom() {
  return (
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    "SwypeJobs <onboarding@resend.dev>"
  )
}

export const PRODUCTION_DASHBOARD_URL = "https://dashboard.swypejobs.app"

/**
 * Base URL for links people receive (invites, emails). Production always uses the real
 * dashboard domain: invite links used to point at a *.vercel.app preview address.
 */
export function siteUrl() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim() || "").replace(/\/+$/, "")
  const production = process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production"
  if (raw && !(production && /\.vercel\.app$/i.test(raw))) return raw
  if (production) return PRODUCTION_DASHBOARD_URL
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`
  return "http://localhost:3000"
}

function resendKey() {
  return process.env.RESEND_API_KEY?.trim() || null
}

function smtpTransport() {
  const user = process.env.SMTP_USER?.trim()
  const pass = process.env.SMTP_PASS?.trim()
  if (!user || !pass) return null
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com"
  const port = Number(process.env.SMTP_PORT || 465)
  const secure = process.env.SMTP_SECURE === "false" ? false : port === 465
  return nodemailer.createTransport({ host, port, secure, auth: { user, pass } })
}

export function emailConfigured() {
  return Boolean(brevoConfigured() || resendKey() || smtpTransport())
}

export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (brevoConfigured()) {
    const sent = await sendWithBrevo(message)
    // A Brevo outage falls through to the next configured provider instead of dropping the email.
    if (sent.ok || !(resendKey() || smtpTransport())) return sent
    console.error("[email] Brevo failed, trying fallback provider:", sent.error)
  } else if (process.env.BREVO_API_KEY?.trim()) {
    console.warn("[email] BREVO_API_KEY is set but no sender: set BREVO_SENDER_EMAIL or EMAIL_FROM")
  }

  const key = resendKey()
  if (key) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: mailFrom(),
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      })
      if (!res.ok) {
        const detail = await res.text().catch(() => "")
        return { ok: false, error: `Resend ${res.status}: ${detail.slice(0, 300)}` }
      }
      const json = (await res.json().catch(() => ({}))) as { id?: string }
      return { ok: true, id: json.id }
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Resend request failed" }
    }
  }

  const transport = smtpTransport()
  if (!transport) return { ok: false, skipped: true, error: "Email not configured" }
  try {
    const info = await transport.sendMail({ from: mailFrom(), ...message })
    return { ok: true, id: info.messageId }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "SMTP send failed" }
  }
}
