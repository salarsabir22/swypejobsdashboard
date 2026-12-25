import { describe, expect, it } from "vitest"
import { maskNames, MAX_MESSAGES, parseMessages, systemPrompt, unmaskNames } from "./hiring"

const people = [{ name: "Ayesha Khan" }, { name: "Ali Raza" }, { name: "Ali Shah" }]

describe("hiring assistant", () => {
  it("accepts a chat that ends with the recruiter, and nothing else", () => {
    expect(parseMessages([{ role: "user", content: " Hi " }])).toEqual([{ role: "user", content: "Hi" }])
    expect(parseMessages([{ role: "assistant", content: "Hi" }])).toBeNull()
    expect(parseMessages([{ role: "system", content: "x" }, { role: "user", content: "x" }])).toBeNull()
    expect(parseMessages("hi")).toBeNull()
    expect(parseMessages(Array.from({ length: 40 }, () => ({ role: "user", content: "x" })))).toHaveLength(MAX_MESSAGES)
  })

  it("masks names on the way out and restores them in the answer", () => {
    expect(maskNames("Compare ayesha khan with Ali Raza", people)).toBe("Compare [A1] with [A2]")
    expect(maskNames("Is Ayesha a fit?", people)).toBe("Is [A1] a fit?")
    // Two people called Ali: a first name alone is left as it is. "Alison" is never touched.
    expect(maskNames("Ali or Alison?", people)).toBe("Ali or Alison?")
    expect(unmaskNames("[A1] beats A3, not [A9].", people)).toBe("Ayesha Khan beats Ali Shah, not [A9].")
  })

  it("never puts applicant names in the prompt", () => {
    const applicant = { name: "Ayesha Khan", degree: "BBA", university: "IoBM", graduationYear: 2026, skills: ["Excel"], work: [] }
    const prompt = systemPrompt([], null, [applicant])
    expect(prompt).toContain('"id":"A1"')
    expect(prompt).not.toContain("Ayesha")
  })
})
