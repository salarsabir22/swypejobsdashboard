import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { htmlToPlain } from "@/lib/resume/html"
import type { CoverLetter, JsonResume } from "@/lib/resume/schema"

const PAGE_W = 612
const PAGE_H = 792
const MARGIN = 54
const INK = rgb(0.08, 0.08, 0.08)
const MUTED = rgb(0.32, 0.32, 0.32)
const LINE = rgb(0.12, 0.12, 0.12)
const RULE = rgb(0.78, 0.78, 0.78)

function latin(value: string) {
  return value.replace(/[^\x09\x0a\x0d\x20-\x7e]/g, " ").replace(/\s+/g, " ").trim()
}

function wrap(font: PDFFont, text: string, size: number, maxWidth: number) {
  const words = latin(text).split(" ").filter(Boolean)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next
    } else {
      if (current) lines.push(current)
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word
        continue
      }
      current = ""
      let segment = ""
      for (const character of word) {
        if (segment && font.widthOfTextAtSize(`${segment}${character}`, size) > maxWidth) {
          lines.push(segment)
          segment = character
        } else {
          segment += character
        }
      }
      current = segment
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : [""]
}

class Writer {
  doc: PDFDocument
  page: PDFPage
  font: PDFFont
  bold: PDFFont
  y: number

  constructor(doc: PDFDocument, page: PDFPage, font: PDFFont, bold: PDFFont) {
    this.doc = doc
    this.page = page
    this.font = font
    this.bold = bold
    this.y = PAGE_H - MARGIN
  }

  ensure(needed = 48) {
    if (this.y > MARGIN + needed) return
    this.page = this.doc.addPage([PAGE_W, PAGE_H])
    this.y = PAGE_H - MARGIN
  }

  gap(n: number) {
    this.y -= n
  }

  text(value: string, opts: { size: number; font?: PDFFont; color?: ReturnType<typeof rgb>; max?: number }) {
    const font = opts.font || this.font
    const width = opts.max ?? PAGE_W - MARGIN * 2
    const lines = wrap(font, value, opts.size, width)
    for (const line of lines) {
      this.ensure(opts.size + 6)
      this.page.drawText(line, {
        x: MARGIN,
        y: this.y - opts.size,
        size: opts.size,
        font,
        color: opts.color || INK,
      })
      this.y -= opts.size + 4
    }
  }

  heading(label: string) {
    this.ensure(36)
    this.gap(10)
    this.page.drawText(latin(label).toUpperCase(), {
      x: MARGIN,
      y: this.y - 10,
      size: 9,
      font: this.bold,
      color: LINE,
    })
    this.y -= 16
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_W - MARGIN, y: this.y },
      thickness: 0.7,
      color: RULE,
    })
    this.gap(10)
  }

  links(entries: { label: string; url: string }[], size = 9) {
    if (!entries.length) return
    const maxX = PAGE_W - MARGIN
    const separator = "  |  "
    const separatorWidth = this.font.widthOfTextAtSize(separator, size)
    let x = MARGIN
    this.ensure(size + 6)
    let y = this.y - size
    for (const entry of entries) {
      const label = latin(entry.label)
      const width = this.font.widthOfTextAtSize(label, size)
      if (x > MARGIN && x + separatorWidth + width > maxX) {
        this.y -= size + 4
        this.ensure(size + 6)
        x = MARGIN
        y = this.y - size
      }
      if (x > MARGIN) {
        this.page.drawText(separator, { x, y, size, font: this.font, color: MUTED })
        x += separatorWidth
      }
      this.page.drawText(label, { x, y, size, font: this.font, color: INK })
      const annotation = this.doc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [x, y - 2, x + width, y + size + 2],
        Border: [0, 0, 0],
        A: { Type: "Action", S: "URI", URI: PDFString.of(entry.url) },
      })
      this.page.node.addAnnot(this.doc.context.register(annotation))
      x += width
    }
    this.y -= size + 4
  }
}

function httpUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

export async function renderResumePdf(resume: JsonResume) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const page = pdf.addPage([PAGE_W, PAGE_H])
  const w = new Writer(pdf, page, font, bold)
  const b = resume.basics

  if (b.name.trim()) w.text(b.name, { size: 20, font: bold })
  if (b.label?.trim()) w.text(b.label, { size: 10, color: MUTED })
  const meta = [
    b.email,
    b.phone,
    [b.location?.city, b.location?.region].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" | ")
  if (meta) w.text(meta, { size: 9, color: MUTED })
  const links = [
    b.url && httpUrl(b.url) ? { label: "Website", url: httpUrl(b.url)! } : null,
    ...(b.profiles || []).map((profile) => {
      const url = httpUrl(profile.url)
      return url ? { label: profile.network || "Profile", url } : null
    }),
  ].filter((link): link is { label: string; url: string } => link !== null)
  w.links(links)
  w.gap(6)

  if (htmlToPlain(b.summary || "")) {
    w.heading("Summary")
    w.text(htmlToPlain(b.summary || ""), { size: 10 })
  }

  const education = resume.education.filter((e) => e.institution || e.studyType || e.area || e.score || e.endDate)
  if (education.length) {
    w.heading("Education")
    for (const edu of education) {
      const title = [edu.institution, edu.endDate].filter(Boolean).join("  ·  ")
      if (title) w.text(title, { size: 11, font: bold })
      const detail = [edu.studyType, edu.area, edu.score].filter(Boolean).join(" · ")
      if (detail) w.text(detail, { size: 10, color: MUTED })
      w.gap(6)
    }
  }

  const work = resume.work.filter((job) => job.name || job.position || job.summary || job.highlights?.some((h) => htmlToPlain(h)))
  if (work.length) {
    w.heading("Experience")
    for (const job of work) {
      const title = [job.position, job.name].filter(Boolean).join(" · ")
      if (title) w.text(title, { size: 11, font: bold })
      const dates = [job.startDate, job.endDate || "Present"].filter(Boolean).join(" – ")
      if (dates) w.text(dates, { size: 9, color: MUTED })
      if (htmlToPlain(job.summary || "")) w.text(htmlToPlain(job.summary || ""), { size: 10 })
      for (const h of job.highlights || []) {
        const line = htmlToPlain(h)
        if (line) w.text(`- ${line}`, { size: 10 })
      }
      w.gap(8)
    }
  }

  const projects = resume.projects.filter((project) => project.name || project.url || project.description || project.highlights?.length)
  if (projects.length) {
    w.heading("Projects")
    for (const project of projects) {
      if (project.name) w.text(project.name, { size: 11, font: bold })
      const projectUrl = project.url ? httpUrl(project.url) : null
      if (projectUrl) w.links([{ label: "Project link", url: projectUrl }])
      if (htmlToPlain(project.description || "")) w.text(htmlToPlain(project.description || ""), { size: 10 })
      for (const h of project.highlights || []) {
        const highlight = htmlToPlain(h)
        if (highlight) w.text(`- ${highlight}`, { size: 10 })
      }
      w.gap(8)
    }
  }

  const skills = resume.skills.map((s) => s.name).filter(Boolean)
  if (skills.length) {
    w.heading("Skills")
    w.text(skills.join("  ·  "), { size: 10 })
  }

  const languages = resume.languages?.filter((row) => row.language)
  if (languages?.length) {
    w.heading("Languages")
    w.text(
      languages
        .map((row) => [row.language, row.fluency].filter(Boolean).join(" — "))
        .join("  ·  "),
      { size: 10 }
    )
  }

  const certificates = resume.certificates?.filter((row) => row.name || row.issuer || row.date)
  if (certificates?.length) {
    w.heading("Certificates")
    for (const row of certificates) {
      w.text([row.name, row.issuer, row.date].filter(Boolean).join(" · "), { size: 10 })
    }
  }

  const awards = resume.awards?.filter((row) => row.title || row.date || htmlToPlain(row.summary || ""))
  if (awards?.length) {
    w.heading("Awards")
    for (const row of awards) {
      const title = [row.title, row.date].filter(Boolean).join(" · ")
      if (title) w.text(title, { size: 11, font: bold })
      if (htmlToPlain(row.summary || "")) w.text(htmlToPlain(row.summary || ""), { size: 10 })
    }
  }

  return pdf.save()
}

export async function renderCoverLetterPdf(letter: CoverLetter, name?: string) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const page = pdf.addPage([PAGE_W, PAGE_H])
  const w = new Writer(pdf, page, font, bold)
  const heading = [letter.role, letter.company].filter(Boolean).join(" · ") || letter.title
  w.text(name || letter.title, { size: 16, font: bold })
  w.text(heading, { size: 11, color: MUTED })
  w.gap(16)
  for (const para of htmlToPlain(letter.body).split(/\n+/)) {
    if (!para.trim()) {
      w.gap(8)
      continue
    }
    w.text(para.replace(/^•\s*/, "• "), { size: 11 })
    w.gap(8)
  }
  return pdf.save()
}

export function downloadPdfBytes(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function slugName(value: string) {
  return latin(value || "document")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "document"
}

export function resumePdfFilename(fullName: string) {
  const name = fullName
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[. ]+$/g, "")
  return `${name || "Resume"} - Resume.pdf`
}
