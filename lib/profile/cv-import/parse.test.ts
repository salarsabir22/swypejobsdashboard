import { describe, expect, it } from "vitest"
import { findPhone, parseCvText, parseDateToken } from "./parse"

const STUDENT_CV = `AYESHA KHAN
Business Analytics Student | Aspiring Data Analyst
Karachi, Pakistan
ayesha.khan@gmail.com | +92 300 1234567 | linkedin.com/in/ayesha-khan-92 | github.com/ayeshak

SUMMARY
Final-year BBA student focused on analytics and reporting. Looking for a data analyst internship.

EDUCATION
Institute of Business Management (IoBM), Karachi
BBA in Finance
2021 - 2025
CGPA: 3.45/4.00
Beaconhouse College Campus
A Levels
2019 - 2021

EXPERIENCE
Data Analyst Intern
Engro Corporation, Karachi
Jun 2024 - Aug 2024
• Built a Power BI dashboard tracking weekly fertiliser sales across 12 regions.
• Cleaned and merged 3 years of distributor data in SQL.
Marketing Ambassador | Daraz | Mar 2023 – Present
• Ran campus campaigns that brought in 400 sign-ups.

SKILLS
Excel, SQL, Power BI, Python
Communication; Teamwork

LANGUAGES
English, Urdu
`

const LINKEDIN_PDF = `Contact
omar.siddiqui@outlook.com
www.linkedin.com/in/omar-
siddiqui-dev (LinkedIn)
Top Skills
React.js
TypeScript
Node.js
Languages
English (Full Professional)
Urdu (Native or Bilingual)
Omar Siddiqui
Frontend Engineer at Careem | React, TypeScript
Lahore, Punjab, Pakistan
Summary
I build fast, accessible web apps.
Experience
Careem
Frontend Engineer
July 2023 - Present (1 year 6 months)
Lahore, Punjab, Pakistan
Building the rider web app in React and TypeScript.
Arbisoft
Software Engineering Intern
June 2022 - August 2022 (3 months)
Lahore, Punjab, Pakistan
Page 1 of 2
Education
FAST National University of Computer and Emerging Sciences
Bachelor of Science - BS, Computer Science · (2019 - 2023)
`

const INLINE_CV = `Bilal Ahmed
bilal.ahmed@yahoo.com
0321-7654321
https://bilal.dev

Professional Experience
Software Engineer, Systems Limited — 01/2023 – Present
- Maintained payment APIs serving 2M requests a day.
Teaching Assistant, LUMS — Sep 2021 to May 2022
- Graded assignments for Data Structures.

Education
BS Computer Science, Lahore University of Management Sciences, 2018 - 2022, GPA 3.6

Technical Skills
Languages: Java, Go, SQL
Tools: Docker / Kubernetes, Git
`

describe("parseDateToken", () => {
  it("normalises months, numeric months and years", () => {
    expect(parseDateToken("Jun 2024")).toBe("2024-06")
    expect(parseDateToken("September 2021")).toBe("2021-09")
    expect(parseDateToken("01/2023")).toBe("2023-01")
    expect(parseDateToken("2019")).toBe("2019")
    expect(parseDateToken("soon")).toBe("")
  })
})

describe("findPhone", () => {
  it("finds phone numbers and ignores year ranges", () => {
    expect(findPhone("Call +92 300 1234567 today")).toBe("+92 300 1234567")
    expect(findPhone("2019 - 2023")).toBe("")
  })
})

describe("parseCvText: a typical student CV", () => {
  const cv = parseCvText(STUDENT_CV)

  it("reads the header", () => {
    expect(cv.name).toBe("Ayesha Khan")
    expect(cv.headline).toBe("Business Analytics Student | Aspiring Data Analyst")
    expect(cv.email).toBe("ayesha.khan@gmail.com")
    expect(cv.phone).toBe("+92 300 1234567")
    expect(cv.linkedin).toBe("https://www.linkedin.com/in/ayesha-khan-92")
    expect(cv.github).toBe("https://github.com/ayeshak")
    expect(cv.linkedinFormat).toBe(false)
  })

  it("reads the summary and skills", () => {
    expect(cv.summary).toMatch(/^Final-year BBA student/)
    expect(cv.skills).toEqual(["Excel", "SQL", "Power BI", "Python", "Communication", "Teamwork"])
  })

  it("reads education entries", () => {
    expect(cv.education).toHaveLength(2)
    expect(cv.education[0]).toMatchObject({
      institution: "Institute of Business Management (IoBM)",
      degree: "BBA in Finance",
      department: "Finance",
      startYear: "2021",
      endYear: "2025",
      cgpa: "3.45",
    })
    expect(cv.education[1]).toMatchObject({ institution: "Beaconhouse College Campus", degree: "A Levels", endYear: "2021" })
  })

  it("reads experience entries with dates and bullets", () => {
    expect(cv.experience).toHaveLength(2)
    expect(cv.experience[0]).toMatchObject({
      position: "Data Analyst Intern",
      company: "Engro Corporation",
      location: "Karachi",
      startDate: "2024-06",
      endDate: "2024-08",
      current: false,
    })
    expect(cv.experience[0].highlights).toHaveLength(2)
    expect(cv.experience[1]).toMatchObject({ position: "Marketing Ambassador", company: "Daraz", startDate: "2023-03", current: true })
    expect(cv.experience[1].highlights[0]).toMatch(/campus campaigns/)
  })
})

describe("parseCvText: LinkedIn 'Save to PDF' export", () => {
  const cv = parseCvText(LINKEDIN_PDF)

  it("detects the format and reads the sidebar", () => {
    expect(cv.linkedinFormat).toBe(true)
    expect(cv.email).toBe("omar.siddiqui@outlook.com")
    expect(cv.linkedin).toBe("https://www.linkedin.com/in/omar-siddiqui-dev")
    expect(cv.skills).toEqual(["React.js", "TypeScript", "Node.js"])
  })

  it("finds the name and headline after the sidebar", () => {
    expect(cv.name).toBe("Omar Siddiqui")
    expect(cv.headline).toBe("Frontend Engineer at Careem | React, TypeScript")
    expect(cv.summary).toBe("I build fast, accessible web apps.")
  })

  it("reads company-then-title experience blocks", () => {
    expect(cv.experience).toHaveLength(2)
    expect(cv.experience[0]).toMatchObject({
      company: "Careem",
      position: "Frontend Engineer",
      startDate: "2023-07",
      current: true,
      location: "Lahore, Punjab, Pakistan",
    })
    expect(cv.experience[0].highlights[0]).toMatch(/rider web app/)
    expect(cv.experience[1]).toMatchObject({
      company: "Arbisoft",
      position: "Software Engineering Intern",
      startDate: "2022-06",
      endDate: "2022-08",
    })
  })

  it("reads the education line", () => {
    expect(cv.education).toEqual([
      {
        institution: "FAST National University of Computer and Emerging Sciences",
        degree: "Bachelor of Science - BS, Computer Science",
        department: "Computer Science",
        startYear: "2019",
        endYear: "2023",
        cgpa: "",
      },
    ])
  })
})

describe("parseCvText: one-line entries", () => {
  const cv = parseCvText(INLINE_CV)

  it("reads contact details and a portfolio link", () => {
    expect(cv.name).toBe("Bilal Ahmed")
    expect(cv.phone).toBe("0321-7654321")
    expect(cv.portfolio).toBe("https://bilal.dev")
  })

  it("splits title and company from the same line as the dates", () => {
    expect(cv.experience).toHaveLength(2)
    expect(cv.experience[0]).toMatchObject({ position: "Software Engineer", company: "Systems Limited", startDate: "2023-01", current: true })
    expect(cv.experience[1]).toMatchObject({ position: "Teaching Assistant", company: "LUMS", startDate: "2021-09", endDate: "2022-05" })
  })

  it("splits a one-line education entry", () => {
    expect(cv.education[0]).toMatchObject({
      institution: "Lahore University of Management Sciences",
      degree: "BS Computer Science",
      startYear: "2018",
      endYear: "2022",
      cgpa: "3.60",
    })
  })

  it("drops skill labels", () => {
    expect(cv.skills).toEqual(["Java", "Go", "SQL", "Docker", "Kubernetes", "Git"])
  })

  it("returns empty fields for empty input", () => {
    const empty = parseCvText("")
    expect(empty.name).toBe("")
    expect(empty.education).toEqual([])
    expect(empty.experience).toEqual([])
  })
})
