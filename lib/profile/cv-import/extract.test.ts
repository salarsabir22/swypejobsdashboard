// @vitest-environment node
import { describe, expect, it } from "vitest"
import { strToU8, zipSync } from "fflate"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { detectCvKind, extractCvText } from "./extract"
import { parseCvText } from "./parse"

async function samplePdf(lines: string[]) {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  lines.forEach((line, i) => page.drawText(line, { x: 50, y: 790 - i * 18, size: 11, font }))
  return pdf.save()
}

function sampleDocx(paragraphs: string[]) {
  const body = paragraphs.map((p) => `<w:p><w:r><w:t>${p.replace(/&/g, "&amp;")}</w:t></w:r></w:p>`).join("")
  return zipSync({
    "word/document.xml": strToU8(`<?xml version="1.0"?><w:document xmlns:w="x"><w:body>${body}</w:body></w:document>`),
  })
}

const LINES = [
  "Sara Malik",
  "sara.malik@gmail.com | +92 333 5551234",
  "Education",
  "BS Computer Science, NED University, 2020 - 2024",
  "Skills",
  "Python, SQL, Tableau",
]

describe("extractCvText", () => {
  it("rejects files that are not PDF or DOCX", async () => {
    expect(detectCvKind(strToU8("hello"))).toBeNull()
    await expect(extractCvText(strToU8("just some plain text, not a CV file at all"))).rejects.toThrow(/PDF or Word/)
  })

  it("reads text lines from a PDF", async () => {
    const bytes = await samplePdf(LINES)
    expect(detectCvKind(bytes)).toBe("pdf")
    const parsed = parseCvText(await extractCvText(bytes))
    expect(parsed.name).toBe("Sara Malik")
    expect(parsed.email).toBe("sara.malik@gmail.com")
    expect(parsed.skills).toEqual(["Python", "SQL", "Tableau"])
    expect(parsed.education[0]).toMatchObject({ institution: "NED University", degree: "BS Computer Science", endYear: "2024" })
  })

  it("reads paragraphs from a DOCX", async () => {
    const bytes = sampleDocx(LINES)
    expect(detectCvKind(bytes)).toBe("docx")
    const text = await extractCvText(bytes)
    expect(text.split("\n")[0]).toBe("Sara Malik")
    expect(parseCvText(text).phone).toBe("+92 333 5551234")
  })
})
