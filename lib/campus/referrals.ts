/**
 * Alumni referral leads (QA FEAT-8): an alumnus flags an opening at their company and
 * their career office follows up with the employer. Stored in `alumni_referrals`
 * (migration 20261212_qa_fixes.sql, section 10).
 */

export type ReferralInput = { company?: unknown; role?: unknown; link?: unknown; note?: unknown }
export type ReferralFields = { company: string; role: string; link: string | null; note: string | null }
export type ReferralErrors = Partial<Record<keyof ReferralFields, string>>

function text(value: unknown) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""
}

export function validateReferral(input: ReferralInput): { fields: ReferralFields; errors: ReferralErrors } {
  const errors: ReferralErrors = {}
  const company = text(input.company)
  const role = text(input.role)
  const rawLink = text(input.link)
  const note = typeof input.note === "string" ? input.note.trim() : ""

  if (company.length < 2) errors.company = "Add your company’s name."
  else if (company.length > 120) errors.company = "Keep it under 120 characters."
  if (role.length < 2) errors.role = "Add the role or team that’s hiring."
  else if (role.length > 120) errors.role = "Keep it under 120 characters."

  let link: string | null = null
  if (rawLink) {
    try {
      const url = new URL(/^https?:\/\//i.test(rawLink) ? rawLink : `https://${rawLink}`)
      if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) throw new Error("bad")
      link = url.toString()
    } catch {
      errors.link = "Enter a full web address, like https://careers.example.com/job/123."
    }
  }
  if (note.length > 1000) errors.note = "Keep the note under 1,000 characters."

  return { fields: { company, role, link, note: note || null }, errors }
}

/** Postgres/PostgREST "relation does not exist" — table not migrated yet. */
export function isMissingTableError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  return error.code === "42P01" || error.code === "PGRST205" || /relation .* does not exist|could not find the table/i.test(error.message || "")
}

export const REFERRAL_STATUSES = ["new", "contacted", "posted", "closed"] as const
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number]

export const REFERRAL_STATUS_LABEL: Record<ReferralStatus, string> = {
  new: "New",
  contacted: "Employer contacted",
  posted: "Job posted",
  closed: "Closed",
}
