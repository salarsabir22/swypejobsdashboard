import { describe, expect, it } from "vitest"
import { strFromU8, unzipSync } from "fflate"
import { toXlsx } from "./xlsx"
import { fmtSmallCell, suppressSmallCells } from "@/lib/campus/privacy"
import { pct } from "@/lib/campus/helpers"

describe("toXlsx", () => {
  it("writes a real OOXML workbook with one worksheet per sheet", () => {
    const bytes = toXlsx([
      { name: "Summary", columns: ["metric", "value"], rows: [{ metric: "Placements <&>", value: 12 }] },
      { name: "Summary", columns: ["a"], rows: [] },
    ])
    expect(bytes[0]).toBe(0x50) // "PK" zip header
    expect(bytes[1]).toBe(0x4b)
    const files = unzipSync(bytes)
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"])
    )
    const workbook = strFromU8(files["xl/workbook.xml"])
    expect(workbook).toContain('name="Summary"')
    expect(workbook).toContain('name="Summary 2"') // duplicate sheet names are made unique
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"])
    expect(sheet).toContain("Placements &lt;&amp;&gt;")
    expect(sheet).toContain("<v>12</v>") // numbers stay numeric
  })
})

describe("campus privacy and rates", () => {
  it("hides cells below 5", () => {
    expect(fmtSmallCell(1)).toBe("<5")
    expect(fmtSmallCell(0)).toBe("0")
    expect(fmtSmallCell(12)).toBe("12")
    const rows = suppressSmallCells([
      { label: "Female", value: 9 },
      { label: "A", value: 2 },
      { label: "B", value: 3 },
      { label: "C", value: 1 },
    ])
    expect(rows.every((row) => row.value >= 5)).toBe(true)
    expect(rows.map((row) => row.label)).toEqual(["Female", "Other groups (fewer than 5 each)"])
    expect(suppressSmallCells([{ label: "X", value: 7 }, { label: "Y", value: 1 }])).toEqual([{ label: "X", value: 7 }])
  })

  it("caps rates at 100%", () => {
    expect(pct(13, 10)).toBe(100)
    expect(pct(1, 4)).toBe(25)
    expect(pct(1, 0)).toBeNull()
  })
})
