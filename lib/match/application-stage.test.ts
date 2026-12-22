import { describe, expect, it } from "vitest"
import { isApplicationStageFilter, reachedApplicationStage } from "./application-stage"

describe("application stage filter", () => {
  it("accepts only known stages from the URL", () => {
    expect(isApplicationStageFilter("shortlisted")).toBe(true)
    expect(isApplicationStageFilter("interested")).toBe(true)
    expect(isApplicationStageFilter("applied")).toBe(false)
    expect(isApplicationStageFilter("toString")).toBe(false)
    expect(isApplicationStageFilter(["shortlisted"])).toBe(false)
    expect(isApplicationStageFilter(undefined)).toBe(false)
  })

  it("lists only applications at exactly that stage", () => {
    expect(reachedApplicationStage("Shortlisted", "shortlisted")).toBe(true)
    expect(reachedApplicationStage("Chatting", "shortlisted")).toBe(false)
    expect(reachedApplicationStage("Interview", "shortlisted")).toBe(false)
    expect(reachedApplicationStage("Chatting", "viewed")).toBe(false)
    expect(reachedApplicationStage("Hired", "offer")).toBe(true)
    expect(reachedApplicationStage("Closed", "viewed")).toBe(false)
  })

  it("counts every reply from an employer as interested", () => {
    expect(reachedApplicationStage("Chatting", "interested")).toBe(true)
    expect(reachedApplicationStage("Interview", "interested")).toBe(true)
    expect(reachedApplicationStage("Viewed", "interested")).toBe(false)
    expect(reachedApplicationStage("Closed", "interested")).toBe(false)
  })
})
