/**
 * Turn a database error into a sentence a person can act on. Raw Postgres text such as
 * `violates check constraint "matches_pipeline_status_check"` must never reach the screen.
 */
export function friendlyDbError(error: { message?: string | null; code?: string | null } | null | undefined, action = "save that") {
  const message = error?.message || ""
  if (!message) return `Couldn’t ${action}. Try again.`
  if (/check constraint/i.test(message) && /status/i.test(message)) {
    return `Couldn’t ${action}: this option isn’t switched on yet. We’ve been told, so try again later or pick another option.`
  }
  if (/check constraint/i.test(message)) return `Couldn’t ${action}: one of the values isn’t allowed. Check the form and try again.`
  if (/duplicate key|unique constraint/i.test(message)) return `That’s already saved.`
  if (/row-level security|permission denied|42501/i.test(message)) return `You don’t have permission to ${action}.`
  if (/network|fetch failed|Failed to fetch/i.test(message)) return `Couldn’t ${action}: check your connection and try again.`
  // Short, human messages raised on purpose by our own triggers pass through.
  if (message.length < 120 && !/violates|relation|column|syntax|constraint|null value|PGRST|JWT/i.test(message)) return message
  return `Couldn’t ${action}. Try again, and tell us if it keeps happening.`
}

/** A booking link worth sending: http(s), a real host, no spaces, not the sample from the placeholder. */
export function isUsableBookingUrl(value: string) {
  try {
    const url = new URL(value)
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.hostname.includes(".") &&
      !/\s/.test(value) &&
      !/calendly\.com\/your-company/i.test(value)
    )
  } catch {
    return false
  }
}

/**
 * An outside link as typed by staff, made openable: "www.uni.edu/apply" becomes
 * "https://www.uni.edu/apply". Returns null when it can't be a web address, so callers
 * can refuse it (links with no https opened as broken paths inside the dashboard).
 */
export function normalizeExternalUrl(value: string | null | undefined): string | null {
  const raw = (value || "").trim()
  if (!raw) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, "")}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== "https:" && url.protocol !== "http:") return null
    if (!url.hostname.includes(".") || /\s/.test(raw)) return null
    return url.toString()
  } catch {
    return null
  }
}

/** Postgres/PostgREST errors that mean "this column isn't deployed yet". */
export function isMissingColumnError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist|schema cache/i.test(error.message || "")
}
