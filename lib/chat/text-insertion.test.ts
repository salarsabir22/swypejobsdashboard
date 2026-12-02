import { describe, expect, it } from "vitest"
import { insertAtSelection } from "./text-insertion"

describe("insertAtSelection", () => {
  it("inserts at the caret and returns the new caret position", () => {
    expect(insertAtSelection("hello world", "🙂", 5, 5)).toEqual({
      value: "hello🙂 world",
      cursor: 7,
    })
  })

  it("replaces the selected text", () => {
    expect(insertAtSelection("hello world", "🌟", 6, 11)).toEqual({
      value: "hello 🌟",
      cursor: 8,
    })
  })
})
