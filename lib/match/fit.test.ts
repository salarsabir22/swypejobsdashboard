import { describe, expect, it } from "vitest"
import { profileMatch, profileMatchPercent } from "./fit"

const job = { jobSkills: ["Communication", "Supply Chain", "SAP"], jobLocation: "Lahore" }

describe("profileMatchPercent (DEV-13)", () => {
  it("is the share of required skills the student has", () => {
    expect(profileMatchPercent({ ...job, studentSkills: ["communication"] })).toBe(33)
    expect(profileMatchPercent({ ...job, studentSkills: ["Communication", "SAP"] })).toBe(67)
    expect(profileMatchPercent({ ...job, studentSkills: ["SAP", "supply-chain", "Communication"] })).toBe(100)
  })

  it("is not raised by a matching city, so 1 of 3 skills never shows 60%", () => {
    expect(profileMatchPercent({ ...job, studentSkills: ["Communication"], studentLocations: ["Lahore"] })).toBe(33)
  })

  it("is lowered when the job is on site outside the student's cities", () => {
    const fit = profileMatch({ ...job, studentSkills: ["Communication", "SAP", "Supply Chain"], studentLocations: ["Karachi"] })
    expect(fit).toMatchObject({ percent: 80, outsideCities: true })
  })

  it("does not penalise remote jobs or unknown locations", () => {
    const skills = ["Communication", "SAP", "Supply Chain"]
    expect(profileMatchPercent({ ...job, remote: true, studentSkills: skills, studentLocations: ["Karachi"] })).toBe(100)
    expect(profileMatchPercent({ ...job, jobLocation: null, studentSkills: skills, studentLocations: ["Karachi"] })).toBe(100)
    expect(profileMatchPercent({ ...job, studentSkills: skills })).toBe(100)
  })

  it("returns the matched and missing skills the percentage is built from", () => {
    const fit = profileMatch({ ...job, studentSkills: ["communication"] })
    expect(fit?.matched).toEqual(["Communication"])
    expect(fit?.missing).toEqual(["Supply Chain", "SAP"])
    expect(fit!.percent).toBe(Math.round((fit!.matched.length / (fit!.matched.length + fit!.missing.length)) * 100))
  })

  it("counts a skill listed twice under different spellings once", () => {
    const fit = profileMatch({ jobSkills: ["React", "React.js", "SQL"], studentSkills: ["reactjs"] })
    expect(fit).toMatchObject({ percent: 50, matched: ["React"], missing: ["SQL"] })
  })

  it("is null when either side has no skills", () => {
    expect(profileMatchPercent({ jobSkills: [], studentSkills: ["SQL"] })).toBeNull()
    expect(profileMatchPercent({ jobSkills: ["SQL"], studentSkills: [] })).toBeNull()
    expect(profileMatchPercent({ jobSkills: ["SQL"], studentSkills: ["  "] })).toBeNull()
  })

  it("is 0 when the student has none of the skills", () => {
    expect(profileMatchPercent({ ...job, studentSkills: ["Python"] })).toBe(0)
  })
})
