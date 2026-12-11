/**
 * WhatsApp delivery through the Meta WhatsApp Cloud API. Server-only.
 *
 * Env:
 *   WHATSAPP_TOKEN            permanent system-user access token
 *   WHATSAPP_PHONE_NUMBER_ID  sender phone number id from WhatsApp Manager
 *   WHATSAPP_TEMPLATE_NAME    approved template (recommended). Without it we send a plain
 *                             text message, which Meta only delivers inside a 24-hour
 *                             customer-service window — fine for testing, not for broadcasts.
 *   WHATSAPP_TEMPLATE_LANG    template language code (default "en")
 *   WHATSAPP_DEFAULT_COUNTRY  country calling code for local numbers (default "92", Pakistan)
 *
 * The template is expected to take two body parameters: {{1}} = title, {{2}} = message + link.
 */

const GRAPH_VERSION = "v21.0"

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim())
}

/** Normalise a stored phone number to E.164 digits (no "+"). Returns null when unusable. */
export function toWhatsappNumber(raw: string | null | undefined): string | null {
  if (!raw) return null
  let digits = raw.replace(/[^\d+]/g, "")
  if (!digits) return null
  if (digits.startsWith("+")) digits = digits.slice(1)
  else if (digits.startsWith("00")) digits = digits.slice(2)
  else if (digits.startsWith("0")) {
    const country = (process.env.WHATSAPP_DEFAULT_COUNTRY || "92").replace(/\D/g, "")
    digits = `${country}${digits.slice(1)}`
  }
  digits = digits.replace(/\D/g, "")
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

export type WhatsappResult = { ok: true; id?: string } | { ok: false; skipped?: boolean; error: string }

export async function sendWhatsapp(opts: { to: string; title: string; body: string; link?: string | null }): Promise<WhatsappResult> {
  if (!whatsappConfigured()) return { ok: false, skipped: true, error: "WhatsApp not configured" }
  const to = toWhatsappNumber(opts.to)
  if (!to) return { ok: false, skipped: true, error: "invalid phone number" }

  const message = [opts.body.trim(), opts.link ? opts.link : ""].filter(Boolean).join("\n\n").slice(0, 1000)
  const template = process.env.WHATSAPP_TEMPLATE_NAME?.trim()
  const payload = template
    ? {
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "en" },
          components: [
            {
              type: "body",
              parameters: [
                // Template params can't contain newlines or 4+ consecutive spaces.
                { type: "text", text: opts.title.replace(/\s+/g, " ").slice(0, 200) },
                { type: "text", text: message.replace(/\s+/g, " ").slice(0, 900) },
              ],
            },
          ],
        },
      }
    : {
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { preview_url: Boolean(opts.link), body: `*${opts.title.trim()}*\n\n${message}` },
      }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID!.trim())}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN!.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    )
    const json = (await res.json().catch(() => null)) as {
      messages?: { id?: string }[]
      error?: { message?: string }
    } | null
    if (!res.ok) return { ok: false, error: json?.error?.message || `WhatsApp API ${res.status}` }
    return { ok: true, id: json?.messages?.[0]?.id }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "WhatsApp request failed" }
  }
}
