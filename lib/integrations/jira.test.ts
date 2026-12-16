import { describe, expect, it } from "vitest"
import { feedbackIssueFields } from "./jira"

describe("feedbackIssueFields", () => {
  it("leads with the problem, labels the role and never includes contact details", () => {
    const f = feedbackIssueFields({ liked: "Swiping", disliked: "Saved jobs page is empty", improve: null, role: "student", userId: "u1" })
    expect(f.summary).toBe("[Feedback · student] Saved jobs page is empty")
    expect(f.labels).toEqual(["swypejobs-feedback", "role-student"])
    const text = JSON.stringify(f.description)
    expect(text).toContain("Saved jobs page is empty")
    expect(text).toContain("user id u1")
    expect(text).not.toMatch(/@/)
  })

  it("cuts long summaries", () => {
    const f = feedbackIssueFields({ liked: null, disliked: null, improve: "x".repeat(200), role: null, userId: "u2" })
    expect(f.summary.length).toBeLessThan(120)
    expect(f.summary.endsWith("…")).toBe(true)
  })
})
