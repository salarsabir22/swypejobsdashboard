/** Free-mail domains can't prove which company a recruiter works for. */
const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "hotmail.com",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "yandex.com",
  "mail.com",
  "gmx.com",
  "zoho.com",
])

export function emailDomain(email: string | null | undefined) {
  return email?.split("@")[1]?.trim().toLowerCase() || ""
}

export function isFreeMailDomain(email: string | null | undefined) {
  const domain = emailDomain(email)
  return !domain || FREE_MAIL.has(domain)
}

/** Company website host, e.g. "https://www.unilever.pk/careers" → "unilever.pk". */
export function websiteDomain(url: string | null | undefined) {
  if (!url) return ""
  try {
    const host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase()
    return host.replace(/^www\./, "")
  } catch {
    return ""
  }
}

/** True when the recruiter's work email sits on the company's website domain (or a subdomain). */
export function emailMatchesCompany(email: string | null | undefined, website: string | null | undefined) {
  const mail = emailDomain(email)
  const site = websiteDomain(website)
  if (!mail || !site || isFreeMailDomain(email)) return false
  return mail === site || mail.endsWith(`.${site}`) || site.endsWith(`.${mail}`)
}

/** Normalised company name used to stop duplicates ("Unilever Pakistan Ltd." = "unilever pakistan"). */
export function companyNameKey(name: string | null | undefined) {
  return (name || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(pvt|private|ltd|limited|inc|llc|plc|co|company|corp|corporation|smc)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export type EmployerGate = { ok: true } | { ok: false; status: number; error: string }

/**
 * Can this recruiter publish? Needs a confirmed email and an approved company. A free-mail
 * account is allowed only after a platform admin or campus career office approves the company.
 */
export function employerCanPublish(input: {
  emailConfirmed: boolean
  email: string | null | undefined
  isApproved: boolean | null | undefined
}): EmployerGate {
  if (!input.emailConfirmed) {
    return { ok: false, status: 403, error: "Confirm your work email before posting. Check your inbox for the link." }
  }
  if (input.isApproved !== true) {
    return {
      ok: false,
      status: 403,
      error: isFreeMailDomain(input.email)
        ? "Your company is waiting for verification. Personal email accounts need a career office or admin to approve the company first."
        : "Your company is waiting for verification. You can post once it is approved.",
    }
  }
  return { ok: true }
}
