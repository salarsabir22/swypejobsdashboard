import { describe, expect, it } from "vitest"
import { postAuthRedirect, studentCompleteness } from "./completeness"

describe("postAuthRedirect", () => {
  it("preserves a protected return URL before role defaults", () => {
    expect(
      postAuthRedirect({
        role: "student",
        studentReady: false,
        next: "/campus/cdc-advising?date=upcoming",
      })
    ).toBe("/campus/cdc-advising?date=upcoming")
  })

  it("lands a ready student on Discover", () => {
    expect(postAuthRedirect({ role: "student", studentReady: true })).toBe("/discover")
  })
})

describe("studentCompleteness", () => {
  it("weights real fields and points to the first incomplete item", () => {
    const result = studentCompleteness({
      avatar: "avatar.png",
      bio: "Student bio",
      university: "University",
      skills: ["TypeScript", "React", "SQL"],
      resume: "resume.pdf",
      video: "intro.mp4",
      linkedin: null,
      experience: false,
      projects: false,
    })

    expect(result.percent).toBe(75)
    expect(result.items.find((item) => !item.done)?.href).toBe("/profile/experience")
  })

  it("reaches 100% without the optional video and project, and counts a CV library entry", () => {
    const result = studentCompleteness({
      avatar: "a.png",
      bio: "Bio",
      university: "IoBM",
      skills: ["Excel", "Sales", "Marketing"],
      resume: null,
      hasResumeDocument: true,
      linkedin: "https://linkedin.com/in/x",
      experience: true,
    })
    expect(result.percent).toBe(100)
  })
})
