import { strFromU8, unzipSync } from "fflate"

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024

export type CvFileKind = "pdf" | "docx"

/** Sniff the file type from its bytes, not its name. */
export function detectCvKind(bytes: Uint8Array): CvFileKind | null {
  if (bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf" // %PDF
  if (bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) return "docx" // PK zip
  return null
}

type Item = { str: string; x: number; y: number; width: number; hasEOL: boolean }

/** Rebuild lines in content-stream order so two-column layouts (LinkedIn's sidebar) stay apart. */
function itemsToText(pages: Item[][]) {
  const out: string[] = []
  for (const items of pages) {
    let line = ""
    let prev: Item | null = null
    for (const item of items) {
      if (prev && !prev.hasEOL && Math.abs(item.y - prev.y) > 2) {
        out.push(line)
        line = ""
        prev = null
      }
      if (prev && !prev.hasEOL && line && item.str && !/\s$/.test(line) && !/^\s/.test(item.str) && item.x - (prev.x + prev.width) > 1) {
        line += " "
      }
      line += item.str
      if (item.hasEOL) {
        out.push(line)
        line = ""
        prev = null
      } else {
        prev = item
      }
    }
    if (line) out.push(line)
    out.push("")
  }
  return out.join("\n")
}

async function pdfText(bytes: Uint8Array) {
  const { extractTextItems } = await import("unpdf")
  const { items } = await extractTextItems(new Uint8Array(bytes))
  return itemsToText(items as Item[][])
}

function decodeXml(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&")
}

function docxText(bytes: Uint8Array) {
  const files = unzipSync(bytes, { filter: (file) => file.name === "word/document.xml" })
  const xml = files["word/document.xml"]
  if (!xml) throw new Error("This Word file has no document body.")
  const body = strFromU8(xml)
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    // List paragraphs lose their bullet glyph in the XML; put one back so the parser sees bullets.
    .replace(/<w:p[ >](?:(?!<\/w:p>)[\s\S])*?<w:numPr>/g, (m) => `${m}• `)
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
  return decodeXml(body)
}

/** Plain text of a PDF or DOCX CV. Throws a user-facing message when the file can't be read. */
export async function extractCvText(bytes: Uint8Array): Promise<string> {
  const kind = detectCvKind(bytes)
  if (!kind) throw new Error("Upload a PDF or Word (.docx) file.")
  let text = ""
  try {
    text = kind === "pdf" ? await pdfText(bytes) : docxText(bytes)
  } catch {
    throw new Error(kind === "pdf" ? "We couldn’t read this PDF. Try exporting it again." : "We couldn’t read this Word file.")
  }
  if (text.replace(/\s/g, "").length < 40) {
    throw new Error("This file has almost no text. Scanned or image-only CVs can’t be imported.")
  }
  return text
}
