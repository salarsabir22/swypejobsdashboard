/**
 * Minimal Office Open XML (.xlsx) writer (QA FEAT-10). Replaces the Excel-2003 XML that
 * Excel opened with a "format and extension don't match" warning. One worksheet per
 * sheet, a bold header row, inline strings, numbers kept numeric. Zipped with fflate.
 */
import { strToU8, zipSync } from "fflate"
import { exportText, headerLabel, ISO_DATE, ISO_TIMESTAMP, type Sheet } from "@/lib/export/formats"

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // XML 1.0 forbids most control characters.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
}

function colName(index: number) {
  let n = index + 1
  let name = ""
  while (n > 0) {
    const r = (n - 1) % 26
    name = String.fromCharCode(65 + r) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

/** Indexes into cellXfs in styles.xml. */
const STYLE = { header: 1, text: 2, int: 3, decimal: 4, pct: 5, pctDecimal: 6, date: 7, dateTime: 8 } as const

type Typed = { text: string; number?: number; style: number }

const PERCENT = /^(-?\d+(?:\.\d+)?)\s?%$/
// No leading zeros, so phone numbers and IDs such as "0300..." stay text.
const NUMERIC = /^-?(?:0|[1-9]\d{0,14}|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/

function serial(year: number, month: number, day: number, hour = 0, minute = 0) {
  return Date.UTC(year, month - 1, day, hour, minute) / 86_400_000 + 25_569
}

/**
 * The cell Excel should get (DEV-33): numbers, "45%" and dates become real numbers with a
 * number format, so they sort, sum and filter; everything else is the same text as the CSV.
 */
function typed(value: unknown): Typed {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { text: String(value), number: value, style: Number.isInteger(value) ? STYLE.int : STYLE.decimal }
  }
  const text = exportText(value)
  if (typeof value !== "string" && !(value instanceof Date)) return { text, style: STYLE.text }
  const raw = typeof value === "string" ? value.trim() : ""
  const percent = raw.match(PERCENT)
  if (percent) {
    const n = Number(percent[1])
    return { text, number: n / 100, style: Number.isInteger(n) ? STYLE.pct : STYLE.pctDecimal }
  }
  if (NUMERIC.test(raw)) {
    const n = Number(raw.replace(/,/g, ""))
    return { text, number: n, style: Number.isInteger(n) ? STYLE.int : STYLE.decimal }
  }
  const date = (ISO_DATE.test(raw) ? `${raw} 00:00` : value instanceof Date || ISO_TIMESTAMP.test(raw) ? text : "").match(
    /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/
  )
  if (date) {
    const [y, mo, d, h, mi] = date.slice(1).map(Number)
    const check = new Date(Date.UTC(y, mo - 1, d))
    if (check.getUTCMonth() === mo - 1 && check.getUTCDate() === d) {
      return { text, number: serial(y, mo, d, h, mi), style: ISO_DATE.test(raw) ? STYLE.date : STYLE.dateTime }
    }
  }
  return { text, style: STYLE.text }
}

function cellXml(ref: string, cell: Typed) {
  if (cell.number !== undefined) return `<c r="${ref}" s="${cell.style}"><v>${cell.number}</v></c>`
  if (!cell.text) return `<c r="${ref}" s="${cell.style}"/>`
  return `<c r="${ref}" s="${cell.style}" t="inlineStr"><is><t xml:space="preserve">${esc(cell.text.slice(0, 32767))}</t></is></c>`
}

/** Roughly how many characters the cell shows once formatted. */
function shownWidth(cell: Typed) {
  if (cell.style === STYLE.date) return 10
  if (cell.style === STYLE.dateTime) return 16
  if (cell.number !== undefined) return cell.text.length + Math.floor(cell.text.length / 3) + 1
  return Math.max(0, ...cell.text.split(/\r?\n/).map((line) => line.length))
}

function sheetXml(sheet: Sheet) {
  const header = sheet.columns.map(headerLabel)
  const rows = sheet.rows.map((row) => sheet.columns.map((c) => typed(row[c])))
  const headerXml = `<row r="1">${header
    .map((label, c) => cellXml(`${colName(c)}1`, { text: label, style: STYLE.header }))
    .join("")}</row>`
  const body = rows
    .map((cells, r) => `<row r="${r + 2}">${cells.map((cell, c) => cellXml(`${colName(c)}${r + 2}`, cell)).join("")}</row>`)
    .join("")
  const widths = header
    .map((label, i) => {
      // +3 leaves room for the filter arrow in the header.
      const longest = Math.max(label.length + 3, ...rows.slice(0, 500).map((cells) => shownWidth(cells[i])))
      return `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(10, longest + 2))}" customWidth="1"/>`
    })
    .join("")
  const last = rows.length + 1
  const filter = sheet.columns.length && sheet.rows.length ? `<autoFilter ref="A1:${colName(sheet.columns.length - 1)}${last}"/>` : ""
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${widths ? `<cols>${widths}</cols>` : ""}<sheetData>${headerXml}${body}</sheetData>${filter}</worksheet>`
}

function sheetNames(sheets: Sheet[]) {
  const used = new Set<string>()
  return sheets.map((sheet, i) => {
    const base = (sheet.name || `Sheet${i + 1}`).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || `Sheet${i + 1}`
    let name = base
    let n = 2
    while (used.has(name.toLowerCase())) name = `${base.slice(0, 28)} ${n++}`
    used.add(name.toLowerCase())
    return name
  })
}

export const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export function toXlsx(input: Sheet[]): Uint8Array {
  const sheets = input.length ? input : [{ name: "Report", columns: ["value"], rows: [] }]
  const names = sheetNames(sheets)
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
      .map((name, i) => `<sheet name="${esc(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.0#"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/><numFmt numFmtId="166" formatCode="yyyy-mm-dd hh:mm"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>${[3, 164, 9, 10, 165, 166]
      .map((id) => `<xf numFmtId="${id}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>`)
      .join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`),
  }
  sheets.forEach((sheet, i) => {
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(sheet))
  })
  return zipSync(files, { level: 6 })
}
