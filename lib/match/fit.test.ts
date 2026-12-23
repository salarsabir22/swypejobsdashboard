import { describe, expect, it } from "vitest"
import {
  EXPERIENCE_SCORING,
  MATCH_SCORE_WEIGHTS,
  combineMatchBreakdown,
  describeMatchBreakdown,
  educationScore,
  experienceMonths,
  experienceScore,
  profileMatch,
  profileMatchPercent,
} from "./fit"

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

const NOW = new Date(2026, 11, 24) // 24 Dec 2026

describe("MATCH_SCORE_WEIGHTS (DEV-75)", () => {
  it("counts skills, experience and education equally until the split is decided", () => {
    expect(MATCH_SCORE_WEIGHTS.skills).toBeCloseTo(1 / 3)
    expect(MATCH_SCORE_WEIGHTS.experience).toBeCloseTo(1 / 3)
    expect(MATCH_SCORE_WEIGHTS.education).toBeCloseTo(1 / 3)
  })
})

describe("combineMatchBreakdown", () => {
  it("averages the parts that have data and leaves the rest out", () => {
    expect(combineMatchBreakdown({ skills: 30, experience: 60, education: 90 })).toBeCloseTo(60)
    expect(combineMatchBreakdown({ skills: 40, experience: null, education: 100 })).toBeCloseTo(70)
    expect(combineMatchBreakdown({ skills: 40, experience: null, education: null })).toBe(40)
    expect(combineMatchBreakdown({ skills: null, experience: null, education: null })).toBeNull()
  })

  it("follows custom weights, renormalised over the parts present", () => {
    const w = { skills: 2, experience: 1, education: 1 }
    expect(combineMatchBreakdown({ skills: 100, experience: 0, education: 0 }, w)).toBeCloseTo(50)
    expect(combineMatchBreakdown({ skills: 100, experience: null, education: 0 }, w)).toBeCloseTo(66.67, 1)
  })
})

describe("experienceMonths", () => {
  it("adds internships and jobs, skips projects, counts undated entries as a short stint", () => {
    const work = [
      { name: "Acme", position: "Intern", kind: "internship", startDate: "2026-06", endDate: "2026-08" },
      { name: "Beta", position: "Analyst", kind: "full_time", startDate: "2026-10", current: true },
      { name: "Side", position: "Builder", kind: "project", startDate: "2025-01", endDate: "2025-12" },
      { name: "Gamma", position: "Volunteer", kind: "fellowship" },
    ]
    // 3 (Jun–Aug) + 3 (Oct–Dec, current) + undated fellowship
    expect(experienceMonths(work, NOW)).toBe(6 + EXPERIENCE_SCORING.UNDATED_ENTRY_MONTHS)
  })

  it("is 0 with no work history", () => {
    expect(experienceMonths(null, NOW)).toBe(0)
    expect(experienceMonths("nonsense", NOW)).toBe(0)
  })
})

describe("experienceScore", () => {
  const sixMonthInternship = [{ name: "Acme", position: "Intern", kind: "internship", startDate: "2026-01", endDate: "2026-06" }]

  it("is left out when the job takes anyone", () => {
    expect(experienceScore({ experience_level: "any" }, { work_history: sixMonthInternship }, NOW)).toBeNull()
    expect(experienceScore({}, {}, NOW)).toBeNull()
  })

  it("gives current students the base score for a fresh role and more for internships", () => {
    const student = { still_enrolled: true, graduation_year: 2027 }
    expect(experienceScore({ experience_level: "fresh" }, student, NOW)).toBe(70)
    expect(experienceScore({ experience_level: "fresh" }, { ...student, work_history: sixMonthInternship }, NOW)).toBe(100)
  })

  it("gives an earlier graduate 0 for a fresh role", () => {
    expect(experienceScore({ experience_level: "fresh" }, { still_enrolled: false, graduation_year: 2023 }, NOW)).toBe(0)
  })

  it("scores experienced roles by graduation and months of work", () => {
    const grad = { still_enrolled: false, graduation_year: 2024 }
    expect(experienceScore({ experience_level: "experienced" }, grad, NOW)).toBe(40)
    const twoYears = [{ name: "Acme", position: "Analyst", kind: "full_time", startDate: "2025-01", current: true }]
    expect(experienceScore({ experience_level: "experienced" }, { ...grad, work_history: twoYears }, NOW)).toBe(100)
    expect(experienceScore({ experience_level: "experienced" }, { still_enrolled: true, graduation_year: 2027 }, NOW)).toBe(0)
  })
})

describe("educationScore", () => {
  it("is left out when the job sets no education requirement", () => {
    expect(educationScore({}, { degree: "BBA" })).toBeNull()
    expect(educationScore(null, null)).toBeNull()
  })

  it("is the share of requirements met", () => {
    const job = { degree_programs: ["BS Computer Science"], graduation_years: [2026, 2027], min_cgpa: 3 }
    expect(educationScore(job, { degree: "BS (Hons) Computer Science", graduation_year: 2027, cgpa: 3.4 })).toBe(100)
    expect(educationScore(job, { degree: "BBA", graduation_year: 2027, cgpa: 3.4 })).toBe(67)
    expect(educationScore(job, { degree: "BBA", graduation_year: 2030, cgpa: 2.5 })).toBe(0)
  })

  it("does not credit a CGPA the student hasn't added", () => {
    expect(educationScore({ min_cgpa: 3 }, { cgpa: null })).toBe(0)
    expect(educationScore({ min_cgpa: 3 }, { cgpa: "3.00" })).toBe(100)
  })

  it("checks departments and semesters", () => {
    expect(educationScore({ departments: ["Computer Science"] }, { department: "Computer Science" })).toBe(100)
    expect(educationScore({ required_semesters: [6, 7] }, { still_enrolled: true, current_semester: 7 })).toBe(100)
    expect(educationScore({ required_semesters: [6, 7] }, { still_enrolled: false, current_semester: 7 })).toBe(0)
  })
})

describe("profileMatch with experience and education (DEV-75)", () => {
  const skills = { jobSkills: ["Communication", "Supply Chain", "SAP"], jobLocation: "Lahore" }
  const fresh = { experience_level: "fresh", degree_programs: ["BBA"], min_cgpa: 3 }
  const student = { degree: "BBA", cgpa: 3.5, still_enrolled: true, graduation_year: 2027 }

  it("scores a skills-only job exactly as the share of skills (no inflation)", () => {
    const fit = profileMatch({ ...skills, studentSkills: ["Communication"], job: {}, student, now: NOW })
    expect(fit).toMatchObject({ percent: 33, breakdown: { skills: 33, experience: null, education: null } })
  })

  it("weights the three parts equally", () => {
    // skills 1/3 = 33.3, experience 70 (fresh, no internships), education 100 → 67.8
    const fit = profileMatch({ ...skills, studentSkills: ["Communication"], job: fresh, student, now: NOW })
    expect(fit?.breakdown).toEqual({ skills: 33, experience: 70, education: 100 })
    expect(fit?.percent).toBe(68)
  })

  it("keeps the city penalty on top of the combined score", () => {
    const fit = profileMatch({
      ...skills,
      studentSkills: ["Communication", "Supply Chain", "SAP"],
      studentLocations: ["Karachi"],
      job: { degree_programs: ["BBA"] },
      student,
      now: NOW,
    })
    expect(fit).toMatchObject({ percent: 80, outsideCities: true, breakdown: { skills: 100, education: 100 } })
  })

  it("still scores experience and education when the job lists no skills", () => {
    const fit = profileMatch({ jobSkills: [], studentSkills: ["SQL"], job: fresh, student, now: NOW })
    expect(fit).toMatchObject({ percent: 85, matched: [], missing: [], breakdown: { skills: null, experience: 70, education: 100 } })
  })

  it("is null when nothing can be compared", () => {
    expect(profileMatch({ jobSkills: [], studentSkills: ["SQL"], job: {}, student })).toBeNull()
  })

  it("lowers the score for a student who misses the education requirements", () => {
    const strong = profileMatch({ ...skills, studentSkills: ["SAP"], job: fresh, student, now: NOW })!
    const weak = profileMatch({ ...skills, studentSkills: ["SAP"], job: fresh, student: { ...student, degree: "BS Physics", cgpa: 2.1 }, now: NOW })!
    expect(weak.breakdown.education).toBe(0)
    expect(weak.percent).toBeLessThan(strong.percent)
  })
})

describe("describeMatchBreakdown", () => {
  it("lists only the parts the job asks about", () => {
    expect(describeMatchBreakdown({ skills: 33, experience: null, education: 100 })).toBe("Skills 33% · Education 100%")
    expect(describeMatchBreakdown({ skills: null, experience: null, education: null })).toBe("")
  })
})
