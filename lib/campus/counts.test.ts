import { describe, expect, it } from "vitest"
import { onePlacementPerStudent } from "@/lib/campus/placements"
import { programLabel } from "@/lib/campus/programs"
import { degreeLevel } from "@/lib/campus/helpers"
import { resolveJobCurrency } from "@/lib/jobs/currency"

const row = (studentId: string, date: string | null, employer = "A") => ({ studentId, student: studentId, date, employer, otherRecords: 0 })

describe("job pay currency", () => {
  it("allows a listed currency on international jobs only", () => {
    expect(resolveJobCurrency(true, "aed")).toBe("AED")
    expect(resolveJobCurrency(false, "USD")).toBe("PKR")
    expect(resolveJobCurrency(true, "DOGE")).toBe("PKR")
  })
})

describe("campus report counts", () => {
  it("counts a student hired several times once, keeping the newest record", () => {
    const rows = onePlacementPerStudent([row("s1", "2026-01-01", "Old"), row("s1", "2026-03-01", "New"), row("s1", null, "Survey"), row("s2", null)])
    expect(rows.map((r) => [r.studentId, r.employer, r.otherRecords])).toEqual([
      ["s1", "New", 2],
      ["s2", "A", 0],
    ])
  })

  it("gives one programme one label however it was typed", () => {
    for (const typed of ["BSAF", "BS Accounting & Finance", "BS Accounting and Finance", "Bachelor of Science in Accounting and Finance"]) {
      expect(programLabel(typed)).toBe("BSAF")
    }
    for (const typed of ["BSCS", "BS Computer Science", "B.Sc. Computer Science", "bs cs"]) expect(programLabel(typed)).toBe("BSCS")
    expect(programLabel("MS Computer Science")).toBe("MSCS")
    expect(programLabel("BS Economics")).toBe("BS Economics")
  })

  it("treats a BBA as a bachelor's degree", () => {
    expect(degreeLevel("BBA")).toBe("Bachelor's")
    expect(degreeLevel("MBA")).toBe("Master's")
  })
})
