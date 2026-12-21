/**
 * Who may open a student's full profile (/candidates/[id], the link behind "Share").
 * The site promises students that only verified employers and their career office see it.
 */
export type ProfileAccess =
  | { ok: true }
  | { ok: false; reason: "signed_out" | "unverified_employer" | "not_allowed" }

export function studentProfileAccess(input: {
  viewerId: string | null | undefined
  studentId: string
  viewerRole: string | null | undefined
  /** recruiter_profiles.is_approved for a recruiter viewer */
  recruiterApproved?: boolean | null
  /** The viewer has a campus_staff row (career office staff). */
  isCampusStaff?: boolean
}): ProfileAccess {
  if (!input.viewerId) return { ok: false, reason: "signed_out" }
  if (input.viewerId === input.studentId) return { ok: true }
  if (input.viewerRole === "admin" || input.viewerRole === "university" || input.isCampusStaff) return { ok: true }
  if (input.viewerRole === "recruiter") {
    return input.recruiterApproved === true ? { ok: true } : { ok: false, reason: "unverified_employer" }
  }
  return { ok: false, reason: "not_allowed" }
}
