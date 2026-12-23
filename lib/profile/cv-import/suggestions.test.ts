import { describe, expect, it } from "vitest"
import type { ParsedCv } from "./parse"
import { buildSuggestions, hasAnySuggestion, type ImportCurrent } from "./suggestions"

const parsed: ParsedCv = {
  name: "Ayesha Khan",
  headline: "Aspiring Data Analyst",
  summary: "",
  email: "ayesha@iobm.edu.pk",
  phone: "+92 300 1234567",
  linkedin: "https://www.linkedin.com/in/ayesha",
  github: "",
  portfolio: "",
  skills: ["Excel", "SQL", "Power BI"],
  education: [
    { institution: "IoBM", degree: "BBA in Finance", department: "Finance", startYear: "2021", endYear: "2025", cgpa: "3.45" },
  ],
  experience: [
    { company: "Engro", position: "Data Analyst Intern", startDate: "2024-06", endDate: "2024-08", current: false, location: "", highlights: [] },
  ],
  linkedinFormat: false,
}

const empty: ImportCurrent = {
  name: "",
  bio: "",
  phone: "",
  personalEmail: "",
  university: "",
  degree: "",
  graduationYear: "",
  cgpa: "",
  linkedin: "",
  github: "",
  portfolio: "",
  skills: [],
  education: [],
  work: [],
}

describe("buildSuggestions", () => {
  it("pre-ticks empty fields only and never offers a university inbox as the personal email", () => {
    const s = buildSuggestions(parsed, { ...empty, name: "Ayesha K.", phone: "0300-1234567" })
    const byKey = Object.fromEntries(s.fields.map((f) => [f.key, f]))
    expect(byKey.name).toMatchObject({ current: "Ayesha K.", suggested: "Ayesha Khan", defaultOn: false })
    expect(byKey.bio).toMatchObject({ suggested: "Aspiring Data Analyst", defaultOn: true })
    expect(byKey.university).toMatchObject({ suggested: "IoBM", defaultOn: true })
    expect(byKey.graduationYear.suggested).toBe("2025")
    expect(byKey.personalEmail).toBeUndefined()
    // 0300-1234567 and +92 300 1234567 differ in digits, so it is offered but not pre-ticked.
    expect(byKey.phone.defaultOn).toBe(false)
  })

  it("skips values that already match and skills already listed", () => {
    const s = buildSuggestions(parsed, {
      ...empty,
      name: "ayesha khan",
      linkedin: "linkedin.com/in/ayesha/",
      skills: ["excel"],
    })
    expect(s.fields.find((f) => f.key === "name")).toBeUndefined()
    expect(s.fields.find((f) => f.key === "linkedin")).toBeUndefined()
    expect(s.skills).toEqual(["SQL", "Power BI"])
  })

  it("respects the skill limit", () => {
    const s = buildSuggestions(parsed, { ...empty, skills: Array.from({ length: 19 }, (_, i) => `Skill ${i}`) })
    expect(s.skills).toEqual(["Excel"])
  })

  it("marks education and experience already on the profile", () => {
    const s = buildSuggestions(parsed, {
      ...empty,
      education: [{ id: "a", institution: "IoBM", degree: "BBA in Finance", department: "", startYear: "", endYear: "", cgpa: "", current: true }],
      work: [{ id: "w", name: "Engro", position: "Data analyst intern", kind: "internship", current: false, highlights: [] }],
    })
    expect(s.education[0].duplicate).toBe(true)
    expect(s.experience[0].duplicate).toBe(true)
    expect(s.experience[0].entry.kind).toBe("internship")
  })

  it("reports when there is nothing new", () => {
    const none: ParsedCv = { ...parsed, name: "", headline: "", email: "", phone: "", linkedin: "", skills: [], education: [], experience: [] }
    expect(hasAnySuggestion(buildSuggestions(none, empty))).toBe(false)
    expect(hasAnySuggestion(buildSuggestions(parsed, empty))).toBe(true)
  })
})
