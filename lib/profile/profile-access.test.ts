import { describe, expect, it } from "vitest"
import { studentProfileAccess, studentProfileView } from "./profile-access"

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

describe("studentProfileView (DEV-72: Anyone)", () => {
  const signedOut = studentProfileAccess({ viewerId: null, studentId, viewerRole: null })
  const otherStudent = studentProfileAccess({ viewerId: "s2", studentId, viewerRole: "student" })
  const unverified = studentProfileAccess({ viewerId: "r1", studentId, viewerRole: "recruiter", recruiterApproved: false })
  const verified = studentProfileAccess({ viewerId: "r1", studentId, viewerRole: "recruiter", recruiterApproved: true })
  const cdc = studentProfileAccess({ viewerId: "c", studentId, viewerRole: "student", isCampusStaff: true })
  const owner = studentProfileAccess({ viewerId: studentId, studentId, viewerRole: "student" })

  it("keeps the profile private from outsiders while Anyone is off (the default)", () => {
    for (const setting of [false, null, undefined]) {
      expect(studentProfileView(signedOut, setting)).toEqual({ view: "private", reason: "signed_out" })
      expect(studentProfileView(otherStudent, setting)).toEqual({ view: "private", reason: "not_allowed" })
      expect(studentProfileView(unverified, setting)).toEqual({ view: "private", reason: "unverified_employer" })
    }
  })

  it("shows outsiders the public view when Anyone is on", () => {
    expect(studentProfileView(signedOut, true)).toEqual({ view: "public" })
    expect(studentProfileView(otherStudent, true)).toEqual({ view: "public" })
    expect(studentProfileView(unverified, true)).toEqual({ view: "public" })
  })

  it("always shows employers, the career office and the student the full profile", () => {
    for (const setting of [true, false, null]) {
      expect(studentProfileView(verified, setting)).toEqual({ view: "full" })
      expect(studentProfileView(cdc, setting)).toEqual({ view: "full" })
      expect(studentProfileView(owner, setting)).toEqual({ view: "full" })
    }
  })
})
