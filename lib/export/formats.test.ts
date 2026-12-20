import { describe, expect, it } from "vitest"
import { strFromU8, unzipSync } from "fflate"
import { toCsv } from "@/lib/admin/export"
import { headerLabel, toCsvSheets } from "./formats"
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
})
