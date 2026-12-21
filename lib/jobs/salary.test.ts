import { describe, expect, it } from "vitest"
import { formatBand, formatSalary } from "./salary"
import { profileMatchPercent } from "@/lib/match/fit"

describe("formatBand", () => {
  it("switches from k to M to B", () => {
    expect(formatBand(700)).toBe("700")
    expect(formatBand(85_000)).toBe("85k")
    expect(formatBand(700_000)).toBe("700k")
    expect(formatBand(999_950)).toBe("1M")
    expect(formatBand(1_500_000)).toBe("1.5M")
    expect(formatBand(700_000_000)).toBe("700M")
    expect(formatBand(2_000_000_000)).toBe("2B")
  })

  it("never prints thousands of k (Kazim #23)", () => {
    expect(formatSalary({ min: 700, max: 700_000_000 })).toBe("PKR 700–700M")
  })
})

describe("profileMatchPercent", () => {
  it("is about the student, not how new the job is", () => {
    // 1 of 3 skills and a different city: well under the old 60%.
    const pct = profileMatchPercent({
      studentSkills: ["Communication"],
      jobSkills: ["Communication", "Supply Chain", "SAP"],
      jobLocation: "Lahore",
      studentLocations: ["Karachi"],
    })
    expect(pct).toBe(27)
  })

  it("is 100 when every skill matches", () => {
    expect(profileMatchPercent({ studentSkills: ["SQL", "Excel"], jobSkills: ["sql", "excel"] })).toBe(100)
  })

  it("counts tools toward skills, and shows nothing without job skills", () => {
    expect(profileMatchPercent({ studentSkills: [], studentTools: ["SAP"], jobSkills: ["SAP"] })).toBe(100)
    expect(profileMatchPercent({ studentSkills: ["SQL"], jobSkills: [] })).toBeNull()
  })

  it("matches the same skill written differently (DEV-13)", () => {
    expect(profileMatchPercent({ studentSkills: ["React.js", "node", "MS Excel"], jobSkills: ["React", "Node.js", "Excel"] })).toBe(100)
    expect(profileMatchPercent({ studentSkills: ["C"], jobSkills: ["C++", "C#"] })).toBe(0)
    expect(profileMatchPercent({ studentSkills: ["Java"], jobSkills: ["JavaScript"] })).toBe(0)
  })

  it("counts any city on the student's profile", () => {
    const job = { studentSkills: ["SQL"], jobSkills: ["SQL"], jobLocation: "Lahore, Pakistan" }
    expect(profileMatchPercent({ ...job, studentLocations: ["Karachi", "Lahore"] })).toBe(100)
    expect(profileMatchPercent({ ...job, studentLocations: ["Karachi"] })).toBe(80) // on site outside their cities: 80% of the skill share
  })
})
