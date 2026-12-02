import { PDFDict, PDFDocument as PdfReader, PDFName, PDFString } from "pdf-lib"
import { describe, expect, it } from "vitest"
import { resumePdfFilename, renderResumePdf } from "@/lib/resume/pdf"
import { resumeFromProfile } from "@/lib/resume/from-profile"

describe("resume PDF export", () => {
  it("uses a readable full-name filename and embeds clickable short profile links", async () => {
    const bytes = await renderResumePdf(
      resumeFromProfile({
        fullName: "Ada Lovelace",
        email: "ada@example.com",
        phone: "+1 555 0100",
        city: "London",
        linkedinUrl: "https://linkedin.com/in/ada",
        githubUrl: "https://github.com/ada",
        portfolioUrl: "https://example.com/ada",
      })
    )
    const pdf = await PdfReader.load(bytes)
    const annotations = pdf.getPage(0).node.Annots()?.asArray() || []
    const firstAnnotation = pdf.context.lookup(annotations[0], PDFDict)
    const action = firstAnnotation.lookup(PDFName.of("A"), PDFDict)
    const uri = action.lookup(PDFName.of("URI"), PDFString).decodeText()

    expect(resumePdfFilename("Ada Lovelace")).toBe("Ada Lovelace - Resume.pdf")
    expect(resumePdfFilename("Ada/Lovelace:")).toBe("AdaLovelace - Resume.pdf")
    expect(annotations).toHaveLength(3)
    expect(uri).toBe("https://example.com/ada")
  })
})
