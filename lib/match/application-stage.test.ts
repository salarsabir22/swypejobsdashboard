import { describe, expect, it } from "vitest"
import { isApplicationStageFilter, reachedApplicationStage } from "./application-stage"

describe("application stage filter", () => {
  it("accepts only known stages from the URL", () => {
    expect(isApplicationStageFilter("shortlisted")).toBe(true)
    expect(isApplicationStageFilter("offer")).toBe(true)
    expect(isApplicationStageFilter("applied")).toBe(false)
    expect(isApplicationStageFilter("toString")).toBe(false)
    expect(isApplicationStageFilter(["shortlisted"])).toBe(false)
    expect(isApplicationStageFilter(undefined)).toBe(false)
  })

  it("counts everyone who got at least that far, never closed ones", () => {
    expect(reachedApplicationStage("Chatting", "shortlisted")).toBe(true)
    expect(reachedApplicationStage("Hired", "shortlisted")).toBe(true)
    expect(reachedApplicationStage("Viewed", "shortlisted")).toBe(false)
    expect(reachedApplicationStage("Interview", "offer")).toBe(false)
    expect(reachedApplicationStage("Closed", "viewed")).toBe(false)
  })
})
