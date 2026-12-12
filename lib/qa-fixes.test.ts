import { describe, expect, it } from "vitest"
import { campusCapsFor } from "@/lib/campus/staff-permissions"
import { validateJob, hasJobErrors } from "@/lib/jobs/validate"
import { jobLiveForStudent } from "@/lib/jobs/moderation"
import { reviewKey } from "@/lib/jobs/curation"
import { formatPkDateTime, pkDayKey, pkDayBounds } from "@/lib/datetime"
import { passwordError } from "@/lib/auth/password"
import { companyNameKey, isFreeMailDomain } from "@/lib/employer/verification"
import { selfAssignableStaffRole } from "@/lib/sso/iobm"

const IOBM = "Institute of Business Management (IoBM), Karachi"

describe("campus permissions (SEC-1, SEC-7)", () => {
  it("only the director and platform admins get Settings", () => {
    expect(campusCapsFor("director").has("view_sso")).toBe(true)
    expect(campusCapsFor("advisor").has("view_sso")).toBe(false)
    expect(campusCapsFor("faculty", null, true).has("view_sso")).toBe(true)
  })
  it("switches can never grant Settings", () => {
    expect(campusCapsFor("advisor", ["approvals", "reports", "equity"]).has("view_sso")).toBe(false)
  })
  it("equity is off by default for every staff role", () => {
    for (const role of ["advisor", "coordinator", "dean", "faculty", "auditor", "unknown"]) {
      expect(campusCapsFor(role).has("view_equity")).toBe(false)
    }
  })
  it("unknown roles fall back to least privilege, and claimed roles are only faculty", () => {
    expect([...campusCapsFor("something-odd")].sort()).toEqual(["view_advising", "view_home"])
    expect(selfAssignableStaffRole("dean")).toBe("faculty")
  })
})

describe("job validation (JOB-1)", () => {
  const good = {
    title: "Brand Intern",
    job_type: "internship",
    description: "x".repeat(120),
    location: "Karachi",
    required_skills: ["Excel"],
    salary_min: 40000,
    salary_max: 60000,
  }
  it("accepts a complete job", () => expect(hasJobErrors(validateJob(good))).toBe(false))
  it("rejects min > max with an error on the max field", () => {
    expect(validateJob({ ...good, salary_min: 100000, salary_max: 5000 }).salary_max).toBeTruthy()
  })
  it("requires salary, description, location and a skill", () => {
    const errors = validateJob({ title: "Front Engineer Intern", job_type: "internship" })
    expect(Object.keys(errors).sort()).toEqual(["description", "location", "required_skills", "salary_max", "salary_min"])
  })
  it("remote roles don't need a city", () => {
    expect(validateJob({ ...good, location: "", is_remote: true }).location).toBeUndefined()
  })
})

describe("student job visibility (JOB-2)", () => {
  const job = { id: "j1", distribution_scope: "network", target_universities: [], moderation_status: "pending" }
  it("hides a pending job until the campus approves it", () => {
    expect(jobLiveForStudent(job, IOBM, new Map())).toBe(false)
    expect(jobLiveForStudent(job, IOBM, new Map([[reviewKey("j1", IOBM), "approved"]]))).toBe(true)
  })
  it("platform approval shows it everywhere; deleted jobs never show", () => {
    expect(jobLiveForStudent({ ...job, moderation_status: "approved" }, null, new Map())).toBe(true)
    expect(jobLiveForStudent({ ...job, moderation_status: "approved", deleted_at: "2026-12-01" }, IOBM, new Map())).toBe(false)
  })
})

describe("dates in Pakistan time (DATA-6)", () => {
  it("00:45 PKT on 11 Dec is 11 Dec, not 10 Dec", () => {
    const at = new Date("2026-12-10T19:45:00Z")
    expect(pkDayKey(at)).toBe("2026-12-11")
    expect(formatPkDateTime(at)).toBe("11 Dec 2026, 12:45 AM")
  })
  it("day bounds start at midnight PKT", () => {
    expect(pkDayBounds("2026-12-11").start.toISOString()).toBe("2026-12-10T19:00:00.000Z")
  })
})

describe("signup rules", () => {
  it("passwords need 10 characters", () => {
    expect(passwordError("123456")).toBeTruthy()
    expect(passwordError("long enough phrase")).toBeNull()
  })
  it("company names and free mail", () => {
    expect(companyNameKey("Unilever Pakistan Ltd.")).toBe(companyNameKey("unilever pakistan"))
    expect(isFreeMailDomain("someone@gmail.com")).toBe(true)
    expect(isFreeMailDomain("hr@unilever.com")).toBe(false)
  })
})

import { appointmentState } from "@/lib/campus/appointments"

describe("appointmentState (FEAT-6)", () => {
  const now = Date.parse("2026-12-12T10:00:00Z")
  it("offers only valid next actions", () => {
    expect(appointmentState("requested", "2026-12-13T10:00:00Z", now).actions).toEqual(["confirmed", "cancelled"])
    expect(appointmentState("confirmed", "2026-12-13T10:00:00Z", now).actions).toEqual(["cancelled"])
    expect(appointmentState("completed", "2026-12-01T10:00:00Z", now).actions).toEqual([])
  })
  it("turns a past confirmed session into Needs outcome", () => {
    const state = appointmentState("confirmed", "2026-12-10T10:00:00Z", now)
    expect(state.display).toBe("needs_outcome")
    expect(state.actions).toEqual(["completed", "no_show"])
  })
})

import { programLabel } from "@/lib/campus/programs"

describe("programLabel", () => {
  it("groups spellings of one programme", () => {
    expect(programLabel("BBA")).toBe("BBA")
    expect(programLabel("bba")).toBe("BBA")
    expect(programLabel("Bachelor of Business Administration (BBA)")).toBe("BBA")
    expect(programLabel("Bachelor OF Business Administration (bba)")).toBe("BBA")
    expect(programLabel("BS Business and Psychology")).toBe("BS Business and Psychology")
    expect(programLabel("")).toBeNull()
  })
})
