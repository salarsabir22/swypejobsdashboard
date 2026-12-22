import { describe, expect, it } from "vitest"
import { skillsMatchForNotice } from "./push"

describe("new-role notice targeting (DEV-48)", () => {
  const job = { required_skills: ["Microsoft Excel", "Supply Chain", "Process Mapping"], location: "Karachi", is_remote: false }

  it("skips students who have only one of three required skills", () => {
    expect(skillsMatchForNotice(job, { skills: ["Excel"], preferred_locations: ["Karachi"] })).toBe(false)
  })

  it("notifies students who have most of the required skills", () => {
    expect(skillsMatchForNotice(job, { skills: ["MS Excel", "supply chain"], preferred_locations: ["Karachi"] })).toBe(true)
  })

  it("skips students with no skills on their profile", () => {
    expect(skillsMatchForNotice(job, { skills: [] })).toBe(false)
  })

  it("falls back to eligibility when the job lists no skills", () => {
    expect(skillsMatchForNotice({ required_skills: [] }, { skills: [] })).toBe(true)
  })
})
