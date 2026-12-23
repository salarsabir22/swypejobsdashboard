/**
 * Brevo (formerly Sendinblue) transactional email sender. Server-only, no SDK: one fetch to
 * POST https://api.brevo.com/v3/smtp/email.
 *
 * Env:
 *   BREVO_API_KEY       API key (Brevo → SMTP & API → API keys). Without it Brevo is skipped.
 *   BREVO_SENDER_EMAIL  Verified sender address. Falls back to the address in EMAIL_FROM.
 *   BREVO_SENDER_NAME   Display name. Falls back to the name in EMAIL_FROM, then "SwypeJobs".
 *
 * Supabase auth emails (signup codes, password resets) are sent by Supabase itself, not by
 * this file. To send those through Brevo, set Supabase → Authentication → SMTP to
 * smtp-relay.brevo.com:587 with your Brevo SMTP login and key.
 */

export const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email"

export type BrevoMessage = {
  to: string
  subject: string
  html: string
  text: string
  toName?: string | null
  replyTo?: string | null
  tags?: string[]
}

export type BrevoSender = { email: string; name: string }

export type BrevoPayload = {
  sender: BrevoSender
  to: { email: string; name?: string }[]
  subject: string
  htmlContent: string
  textContent: string
  replyTo?: { email: string }
  tags?: string[]
}

export type BrevoResult = { ok: true; id?: string } | { ok: false; skipped?: boolean; error: string }

type Env = Record<string, string | undefined>

/** Split `Name <email@x.com>` (or a bare address) into its parts. */
export function parseFromAddress(raw: string | null | undefined): { email: string | null; name: string | null } {
  const value = (raw ?? "").trim()
  if (!value) return { email: null, name: null }
  const match = value.match(/^\s*"?([^"<]*?)"?\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/)
  if (match) return { email: match[2], name: match[1].trim() || null }
  if (/^[^\s@<>]+@[^\s@<>]+$/.test(value)) return { email: value, name: null }
  return { email: null, name: null }
}

/** Sender from BREVO_SENDER_* with EMAIL_FROM as the fallback. Null when no address is known. */
export function brevoSender(env: Env = process.env): BrevoSender | null {
  const from = parseFromAddress(env.EMAIL_FROM)
  const email = env.BREVO_SENDER_EMAIL?.trim() || from.email
  if (!email) return null
  const name = env.BREVO_SENDER_NAME?.trim() || from.name || env.EMAIL_BRAND_NAME?.trim() || "SwypeJobs"
  return { email, name }
}

export function brevoApiKey(env: Env = process.env): string | null {
  return env.BREVO_API_KEY?.trim() || null
}

/** True when both an API key and a sender address are set. */
export function brevoConfigured(env: Env = process.env): boolean {
  return Boolean(brevoApiKey(env) && brevoSender(env))
}

/** Pure: the JSON body Brevo expects. */
export function buildBrevoPayload(message: BrevoMessage, sender: BrevoSender): BrevoPayload {
  const to: BrevoPayload["to"][number] = { email: message.to.trim() }
  if (message.toName?.trim()) to.name = message.toName.trim()
  const payload: BrevoPayload = {
    sender,
    to: [to],
    subject: message.subject,
    htmlContent: message.html,
    textContent: message.text,
  }
  if (message.replyTo?.trim()) payload.replyTo = { email: message.replyTo.trim() }
  if (message.tags?.length) payload.tags = message.tags
  return payload
}

/**
 * Send one email through Brevo. Never throws. Missing configuration returns
 * `{ ok: false, skipped: true }` and logs once per call so callers can fall back.
 */
export async function sendWithBrevo(
  message: BrevoMessage,
  opts: { env?: Env; fetchImpl?: typeof fetch } = {},
): Promise<BrevoResult> {
  const env = opts.env ?? process.env
  const key = brevoApiKey(env)
  const sender = brevoSender(env)
  if (!key || !sender) {
    const missing = !key ? "BREVO_API_KEY" : "BREVO_SENDER_EMAIL"
    console.warn(`[brevo] skipped: ${missing} is not set`)
    return { ok: false, skipped: true, error: `Brevo not configured (${missing} missing)` }
  }
  const doFetch = opts.fetchImpl ?? fetch
  try {
    const res = await doFetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(buildBrevoPayload(message, sender)),
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => "")
      return { ok: false, error: `Brevo ${res.status}: ${detail.slice(0, 300)}` }
    }
    const json = (await res.json().catch(() => ({}))) as { messageId?: string }
    return { ok: true, id: json.messageId }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Brevo request failed" }
  }
}
