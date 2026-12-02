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
})

describe("studentCompleteness", () => {
  it("uses the same 67% completion result and points to the first incomplete item", () => {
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

    expect(result.percent).toBe(67)
    expect(result.items.find((item) => !item.done)?.href).toBe("/profile/details#links")
  })
})
