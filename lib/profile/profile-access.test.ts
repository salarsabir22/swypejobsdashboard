import { describe, expect, it } from "vitest"
import { studentProfileAccess } from "./profile-access"

const studentId = "student-1"

describe("studentProfileAccess", () => {
  it("asks signed-out visitors to sign in", () => {
    expect(studentProfileAccess({ viewerId: null, studentId, viewerRole: null })).toEqual({
      ok: false,
      reason: "signed_out",
    })
  })

  it("lets the student open their own profile", () => {
    expect(studentProfileAccess({ viewerId: studentId, studentId, viewerRole: "student" })).toEqual({ ok: true })
  })

  it("lets verified employers in and keeps unverified ones out", () => {
    expect(
      studentProfileAccess({ viewerId: "r1", studentId, viewerRole: "recruiter", recruiterApproved: true })
    ).toEqual({ ok: true })
    expect(
      studentProfileAccess({ viewerId: "r1", studentId, viewerRole: "recruiter", recruiterApproved: false })
    ).toEqual({ ok: false, reason: "unverified_employer" })
    expect(studentProfileAccess({ viewerId: "r1", studentId, viewerRole: "recruiter" })).toEqual({
      ok: false,
      reason: "unverified_employer",
    })
  })

  it("lets the career office and admins in", () => {
    expect(studentProfileAccess({ viewerId: "a", studentId, viewerRole: "admin" }).ok).toBe(true)
    expect(studentProfileAccess({ viewerId: "u", studentId, viewerRole: "university" }).ok).toBe(true)
    expect(studentProfileAccess({ viewerId: "s", studentId, viewerRole: "student", isCampusStaff: true }).ok).toBe(true)
  })

  it("keeps other students out", () => {
    expect(studentProfileAccess({ viewerId: "s2", studentId, viewerRole: "student" })).toEqual({
      ok: false,
      reason: "not_allowed",
    })
  })
})
