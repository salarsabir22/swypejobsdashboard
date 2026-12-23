/**
 * Who may open a student's full profile (/candidates/[id], the link behind "Share").
 * Verified employers and the career office always see it. Everyone else (signed-out visitors,
 * other students, unverified employers) sees only the public view, and only when the student
 * turned on "Anyone" (student_profiles.public_profile, DEV-72).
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

/**
 * What /candidates/[id] shows (DEV-72):
 * - "full": the student, verified employers, the career office and admins, whatever the setting.
 * - "public": anyone else, when the student turned on "Anyone". No CV, CGPA, contact details,
 *   cities, notes or pipeline data.
 * - "private": anyone else while "Anyone" is off (the default). Nothing about the student is shown.
 */
export type ProfileView =
  | { view: "full" }
  | { view: "public" }
  | { view: "private"; reason: Exclude<ProfileAccess, { ok: true }>["reason"] }

export function studentProfileView(access: ProfileAccess, publicProfile: boolean | null | undefined): ProfileView {
  if (access.ok) return { view: "full" }
  if (publicProfile === true) return { view: "public" }
  return { view: "private", reason: access.reason }
}
