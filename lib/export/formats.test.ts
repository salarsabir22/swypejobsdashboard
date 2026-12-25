import { describe, expect, it } from "vitest"
import { strFromU8, unzipSync } from "fflate"
import { toCsv } from "@/lib/admin/export"
import { exportText, headerLabel, toCsvFiles, toCsvSheets } from "./formats"
import { toXlsx } from "./xlsx"

const sheet = { name: "Students", columns: ["full_name", "cgpa"], rows: [{ full_name: "Ali, Sara", cgpa: 3.5 }] }

describe("export formatting (DEV-33)", () => {
  it("writes readable column names", () => {
    expect(headerLabel("graduation_year")).toBe("Graduation year")
    expect(headerLabel("student_id")).toBe("Student ID")
    expect(headerLabel("Already readable")).toBe("Already readable")
  })

  it("starts a one-table CSV with its header row", () => {
    const expected = '\uFEFFFull name,CGPA\r\n"Ali, Sara",3.5\r\n'
    expect(toCsvSheets([sheet])).toBe(expected)
    expect(toCsv(sheet.columns, sheet.rows)).toBe(expected)
  })

  it("names each table when a CSV holds several", () => {
    expect(toCsvSheets([sheet, { ...sheet, name: "Alumni" }])).toContain("\r\n\r\nAlumni\r\nFull name,CGPA\r\n")
  })

  it("adds a filter over the Excel table", () => {
    const xml = strFromU8(unzipSync(toXlsx([sheet]))["xl/worksheets/sheet1.xml"])
    expect(xml).toContain('<autoFilter ref="A1:B2"/>')
    expect(xml).toContain("Full name")
  })

  it("writes cells people can read instead of raw values", () => {
    expect(exportText("2026-12-17T09:05:00Z")).toBe("2026-12-17 14:05") // campus time
    expect(exportText("2026-12-17T14:05:00")).toBe("2026-12-17 14:05")
    expect(exportText(true)).toBe("Yes")
    expect(exportText(["SQL", null, "Excel"])).toBe("SQL; Excel")
    expect(exportText({ company_name: "Deosai Health" })).toBe("Deosai Health")
    expect(exportText("—")).toBe("")
    expect(exportText(Number.NaN)).toBe("")
  })

  it("splits a report into one CSV per table", () => {
    const files = toCsvFiles([sheet, { ...sheet, name: "Alumni / 2026" }])
    expect(files.map((file) => file.name)).toEqual([expect.stringMatching(/^01-.*\.csv$/), "02-alumni-2026.csv"])
    expect(files[1].content).toBe(toCsvSheets([sheet]))
  })

  it("keeps CSV text from running as a formula", () => {
    const csv = toCsv(["note", "delta"], [{ note: "=HYPERLINK(1)", delta: -3 }])
    expect(csv).toBe("\uFEFFNote,Delta\r\n'=HYPERLINK(1),-3\r\n")
  })

  it("stores numbers, rates and dates in Excel as typed cells", () => {
    const xml = strFromU8(
      unzipSync(
        toXlsx([
          {
            name: "Summary",
            columns: ["metric", "value", "count", "day", "at", "phone", "blank"],
            rows: [{ metric: "Engagement rate", value: "2%", count: "1,234", day: "2026-12-17", at: "2026-12-17T09:05:00Z", phone: "03001234567", blank: "—" }],
          },
        ])
      )["xl/worksheets/sheet1.xml"]
    )
    expect(xml).toContain('<c r="B2" s="5"><v>0.02</v></c>') // percentage
    expect(xml).toContain('<c r="C2" s="3"><v>1234</v></c>')
    expect(xml).toContain('<c r="D2" s="7"><v>46373</v></c>') // 2026-12-17
    expect(xml).toMatch(/<c r="E2" s="8"><v>46373\.5868/) // 14:05 campus time
    expect(xml).toContain("03001234567</t>") // leading zero stays text
    expect(xml).toContain('<c r="G2" s="2"/>')
    expect(xml).not.toContain("—")
  })
})
