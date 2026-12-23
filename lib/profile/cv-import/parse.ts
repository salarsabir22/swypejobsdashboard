/**
 * Deterministic CV parser for "Import from CV" and "Import from LinkedIn PDF".
 *
 * Works on plain text pulled out of a PDF or DOCX: finds section headings (Education,
 * Experience, Skills…), date ranges, emails, phones and links, and turns them into
 * suggestions the student reviews before anything is saved. No AI calls; the same input
 * always gives the same output.
 */

export type ImportedEducation = {
  institution: string
  degree: string
  department: string
  startYear: string
  endYear: string
  cgpa: string
}

export type ImportedExperience = {
  company: string
  position: string
  /** YYYY-MM or YYYY. */
  startDate: string
  /** YYYY-MM or YYYY; empty when current. */
  endDate: string
  current: boolean
  location: string
  highlights: string[]
}

export type ParsedCv = {
  name: string
  headline: string
  summary: string
  email: string
  phone: string
  linkedin: string
  github: string
  portfolio: string
  skills: string[]
  education: ImportedEducation[]
  experience: ImportedExperience[]
  /** The text looked like LinkedIn's "Save to PDF" export. */
  linkedinFormat: boolean
}

type SectionKind =
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "contact"
  | "languages"
  | "certifications"
  | "projects"
  | "other"

const HEADINGS: Record<string, SectionKind> = {
  summary: "summary",
  "professional summary": "summary",
  "career summary": "summary",
  profile: "summary",
  "professional profile": "summary",
  "personal profile": "summary",
  about: "summary",
  "about me": "summary",
  objective: "summary",
  "career objective": "summary",
  experience: "experience",
  "work experience": "experience",
  "professional experience": "experience",
  "relevant experience": "experience",
  "employment": "experience",
  "employment history": "experience",
  "work history": "experience",
  internships: "experience",
  "internship experience": "experience",
  "experience & internships": "experience",
  education: "education",
  "academic background": "education",
  "academic qualifications": "education",
  "educational background": "education",
  "education & training": "education",
  "education and training": "education",
  academics: "education",
  qualifications: "education",
  skills: "skills",
  "top skills": "skills",
  "key skills": "skills",
  "core skills": "skills",
  "technical skills": "skills",
  "skills & tools": "skills",
  "skills and tools": "skills",
  "skills & interests": "skills",
  "core competencies": "skills",
  competencies: "skills",
  "technical proficiencies": "skills",
  tools: "skills",
  contact: "contact",
  "contact information": "contact",
  "contact details": "contact",
  "personal details": "contact",
  "personal information": "contact",
  languages: "languages",
  certifications: "certifications",
  certificates: "certifications",
  "licenses & certifications": "certifications",
  "honors-awards": "other",
  "honors & awards": "other",
  "honours & awards": "other",
  awards: "other",
  achievements: "other",
  publications: "other",
  projects: "projects",
  "academic projects": "projects",
  "personal projects": "projects",
  volunteering: "other",
  "volunteer experience": "other",
  "extracurricular activities": "other",
  "extra-curricular activities": "other",
  activities: "other",
  "leadership & activities": "other",
  interests: "other",
  hobbies: "other",
  references: "other",
  patents: "other",
}

const MONTHS: Record<string, string> = {
  jan: "01", january: "01",
  feb: "02", february: "02",
  mar: "03", march: "03",
  apr: "04", april: "04",
  may: "05",
  jun: "06", june: "06",
  jul: "07", july: "07",
  aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  oct: "10", october: "10",
  nov: "11", november: "11",
  dec: "12", december: "12",
}

const MONTH_RE = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?"
const DATE_TOKEN = `(?:${MONTH_RE}\\s*,?\\s*\\d{4}|\\d{1,2}\\s*[/.-]\\s*\\d{4}|\\d{4})`
const PRESENT_TOKEN = "(?:present|current(?:ly)?|now|ongoing|till date|to date|today)"
const RANGE_RE = new RegExp(
  `(${DATE_TOKEN})\\s*(?:-|–|—|to|until|till)\\s*(${DATE_TOKEN}|${PRESENT_TOKEN})(?:\\s*\\([^)]*\\))?`,
  "i"
)
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const URL_RE = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s,;|()<>]*)?)/gi
const BULLET_RE = /^[\s]*[•●○◦▪■□►▸‣⁃∙·*–\-]+\s*/
const DEGREE_RE =
  /\b(bachelor|master|doctor|ph\.?\s?d|mba|bba|emba|b\.?\s?s\.?c?|m\.?\s?s\.?c?|b\.?\s?a\b|m\.?\s?a\b|b\.?\s?e\b|m\.?\s?e\b|b\.?\s?tech|m\.?\s?tech|b\.?\s?com|m\.?\s?com|m\.?\s?phil|bcs|mcs|llb|llm|mbbs|pharm\.?\s?d|associate degree|diploma|intermediate|matric(?:ulation)?|a[\s-]?levels?|o[\s-]?levels?|hssc|ssc|f\.?\s?sc|i\.?\s?com|ics|high school|igcse|gce)\b/i
const INSTITUTION_RE =
  /\b(university|universit[àé]|college|institute|school|academy|polytechnic|iba|lums|nust|fast|nuces|giki|iobm|szabist|habib|aku|comsats|uet|ned|kips|beaconhouse|city school|grammar)\b/i
const TITLE_WORDS =
  /\b(intern|internship|engineer|developer|analyst|manager|associate|assistant|officer|executive|lead|consultant|designer|specialist|coordinator|trainee|director|head|researcher|research|teaching|representative|ambassador|volunteer|president|vice|member|founder|co-founder|scientist|accountant|auditor|administrator|architect|advisor|adviser|tutor|teacher|instructor|editor|writer|strategist|programmer|technician|supervisor|fellow|apprentice|clerk|marketer|recruiter|partner|owner|cashier|agent|operator)\b/i

function clean(line: string) {
  return line.replace(/\u00a0/g, " ").replace(/[\t ]+/g, " ").trim()
}

function stripBullet(line: string) {
  return line.replace(BULLET_RE, "").trim()
}

function isBullet(line: string) {
  return /^[\s]*[•●○◦▪■□►▸‣⁃∙*]/.test(line) || /^\s*[-–]\s+\S/.test(line)
}

function headingKind(line: string): SectionKind | null {
  const text = clean(line).replace(/[:：]$/, "").trim()
  if (!text || text.length > 40) return null
  const key = text.toLowerCase().replace(/\s+/g, " ")
  return HEADINGS[key] ?? null
}

function titleCase(value: string) {
  return value.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

function looksLikeName(line: string) {
  const text = clean(line)
  if (!text || text.length > 50) return false
  if (/[@\d|/:•·,()]/.test(text)) return false
  if (headingKind(text)) return false
  const words = text.split(" ")
  if (words.length < 2 || words.length > 5) return false
  return words.every((w) => /^\p{Lu}[\p{L}'.-]*$/u.test(w) || /^\p{Lu}+$/u.test(w))
}

function looksLikeLocation(line: string) {
  const text = clean(line)
  if (!text || text.length > 60 || /\d|@/.test(text)) return false
  return /^\p{Lu}[\p{L} .'-]+(,\s*\p{Lu}[\p{L} .'-]+){1,3}$/u.test(text)
}

function isContactLine(line: string) {
  return EMAIL_RE.test(line) || Boolean(findPhone(line)) || /linkedin\.com|github\.com|https?:\/\/|www\./i.test(line)
}

export function findPhone(text: string): string {
  const candidates = text.match(/(?:\+?\d[\d\s().-]{8,18}\d)/g) || []
  for (const raw of candidates) {
    const value = raw.trim()
    const digits = value.replace(/\D/g, "")
    if (digits.length < 10 || digits.length > 15) continue
    // Year ranges such as "2019 - 2023" are not phone numbers.
    if (/^\d{4}\s*[-–]\s*\d{4}$/.test(value)) continue
    if (/(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}/.test(value) && !value.startsWith("+")) continue
    return value.replace(/\s+/g, " ")
  }
  return ""
}

function normalizeUrl(raw: string) {
  const value = raw.replace(/[.,;)]+$/, "")
  return /^https?:\/\//i.test(value) ? value : `https://${value}`
}

function findLinks(text: string) {
  // LinkedIn's PDF wraps long profile URLs over two lines; join them back up first.
  const joined = text.replace(/(linkedin\.com\/in\/[^\s]*)\n([^\s]*\s*\(LinkedIn\))/gi, "$1$2")
  const urls = (joined.match(URL_RE) || []).filter((u) => !EMAIL_RE.test(u) && !/@/.test(u))
  let linkedin = ""
  let github = ""
  let portfolio = ""
  for (const raw of urls) {
    const url = normalizeUrl(raw)
    if (/linkedin\.com\/(in|pub)\//i.test(url)) {
      if (!linkedin) linkedin = url.replace(/^https?:\/\/(?:[a-z]{2,3}\.)?(?:www\.)?linkedin\.com/i, "https://www.linkedin.com")
    } else if (/github\.com\/[^/\s]+/i.test(url)) {
      if (!github) github = url
    } else if (!portfolio && (/\//.test(raw) || /^(https?:\/\/|www\.)/i.test(raw))) {
      if (!/linkedin\.com|github\.com|gmail|outlook|yahoo|hotmail/i.test(url)) portfolio = url
    }
  }
  return { linkedin, github, portfolio }
}

/** "Jun 2023" → "2023-06", "06/2023" → "2023-06", "2023" → "2023". */
export function parseDateToken(raw: string): string {
  const text = raw.trim().toLowerCase().replace(/\.$/, "")
  const monthYear = text.match(new RegExp(`^(${MONTH_RE})\\s*,?\\s*(\\d{4})$`, "i"))
  if (monthYear) {
    const month = MONTHS[monthYear[1].replace(/\./g, "").toLowerCase()]
    return month ? `${monthYear[2]}-${month}` : monthYear[2]
  }
  const numeric = text.match(/^(\d{1,2})\s*[/.-]\s*(\d{4})$/)
  if (numeric) {
    const m = Number(numeric[1])
    return m >= 1 && m <= 12 ? `${numeric[2]}-${String(m).padStart(2, "0")}` : numeric[2]
  }
  const year = text.match(/^(\d{4})$/)
  return year ? year[1] : ""
}

function parseRange(line: string) {
  const match = line.match(RANGE_RE)
  if (!match) return null
  const start = parseDateToken(match[1])
  const endRaw = match[2]
  const current = new RegExp(`^${PRESENT_TOKEN}$`, "i").test(endRaw.trim())
  const end = current ? "" : parseDateToken(endRaw)
  if (!start) return null
  return { start, end, current, matched: match[0] }
}

type Section = { kind: SectionKind; lines: string[] }

function splitSections(lines: string[]) {
  const header: string[] = []
  const sections: Section[] = []
  for (const line of lines) {
    const kind = headingKind(line)
    if (kind) {
      sections.push({ kind, lines: [] })
      continue
    }
    if (sections.length) sections[sections.length - 1].lines.push(line)
    else header.push(line)
  }
  return { header, sections }
}

const SKILL_SPLIT = /\s*(?:,|;|\||•|·|●|▪|\u2022|\s{2,}|\s\/\s)\s*/

function parseSkills(lines: string[], max = 20) {
  const out: string[] = []
  const seen = new Set<string>()
  for (const rawLine of lines) {
    let line = stripBullet(clean(rawLine))
    if (!line) continue
    // "Languages: Python, SQL" → "Python, SQL"
    const labelled = line.match(/^[A-Za-z &/]{2,30}:\s*(.+)$/)
    if (labelled) line = labelled[1]
    for (const part of line.split(SKILL_SPLIT)) {
      const skill = part.replace(/^(and|&)\s+/i, "").replace(/[.]+$/, "").trim()
      if (!skill || skill.length > 40 || skill.split(" ").length > 5) continue
      if (/^\d+$/.test(skill) || EMAIL_RE.test(skill)) continue
      const key = skill.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(skill)
      if (out.length >= max) return out
    }
  }
  return out
}

function splitHeaderParts(text: string) {
  return text
    .split(/\s*(?:\||·|•|—|–|\s-\s|,|\bat\b|@)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)
}

function assignRoleParts(parts: string[], linkedinFormat: boolean) {
  let position = ""
  let company = ""
  let location = ""
  const rest: string[] = []
  for (const part of parts) {
    if (!location && looksLikeLocation(part) && parts.length > 2) {
      location = part
      continue
    }
    rest.push(part)
  }
  // Single-word place names ("Karachi") at the end of a split header are locations too.
  if (rest.length > 2 && /^\p{Lu}[\p{L}]+$/u.test(rest[rest.length - 1]) && !TITLE_WORDS.test(rest[rest.length - 1])) {
    location = location || rest.pop()!
  }
  const titleIndex = rest.findIndex((p) => TITLE_WORDS.test(p))
  if (titleIndex >= 0) {
    position = rest[titleIndex]
    company = rest.find((_p, i) => i !== titleIndex) || ""
  } else if (linkedinFormat) {
    company = rest[0] || ""
    position = rest[1] || ""
  } else {
    position = rest[0] || ""
    company = rest[1] || ""
  }
  return { position, company, location }
}

function isDescriptionLine(line: string) {
  const text = clean(line)
  return isBullet(line) || text.length > 90 || /[.!]$/.test(text)
}

function parseExperience(lines: string[], linkedinFormat: boolean): ImportedExperience[] {
  const dateIdx = lines.map((l, i) => (parseRange(l) ? i : -1)).filter((i) => i >= 0)
  if (!dateIdx.length) return []
  const entries: ImportedExperience[] = []
  // Lines already used as the header of an entry, so the previous entry's bullets stop there.
  const headerStart: number[] = []
  const headerLines: string[][] = []
  const afterDate: number[] = []

  dateIdx.forEach((d, n) => {
    const prevBoundary = n === 0 ? -1 : dateIdx[n - 1]
    const before: string[] = []
    let i = d - 1
    while (i > prevBoundary && before.length < 2) {
      const line = lines[i]
      if (isDescriptionLine(line) || headingKind(line)) break
      // LinkedIn puts the location on the line after the dates; skip it when walking back.
      if (linkedinFormat && n > 0 && i === dateIdx[n - 1] + 1 && looksLikeLocation(line)) break
      before.unshift(clean(line))
      i--
    }
    headerStart.push(d - before.length)
    const range = parseRange(lines[d])!
    const inline = clean(lines[d].replace(range.matched, "")).replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, "")
    const header = [...before]
    if (inline) header.push(inline)
    let next = d + 1
    if (header.length < 2 && next < lines.length && !linkedinFormat) {
      const candidate = lines[next]
      if (candidate && !isDescriptionLine(candidate) && !parseRange(candidate) && !headingKind(candidate)) {
        header.push(clean(candidate))
        next++
      }
    }
    headerLines.push(header)
    afterDate.push(next)
  })

  dateIdx.forEach((d, n) => {
    const range = parseRange(lines[d])!
    const header = headerLines[n]
    const parts = header.length === 1 ? splitHeaderParts(header[0]) : header
    let { position, company, location } = assignRoleParts(parts, linkedinFormat)
    if (header.length === 2) {
      // Two header lines: one is the title, one the company (often "Company, City").
      const [a, b] = header
      const aTitle = TITLE_WORDS.test(a)
      const bTitle = TITLE_WORDS.test(b)
      const [title, org] = aTitle && !bTitle ? [a, b] : bTitle && !aTitle ? [b, a] : linkedinFormat ? [b, a] : [a, b]
      const orgParts = org.split(/\s*,\s*/)
      position = title
      company = orgParts[0]
      if (orgParts.length > 1 && orgParts.slice(1).every((p) => /^\p{Lu}[\p{L} .'-]+$/u.test(p))) location = orgParts.slice(1).join(", ")
    }
    const end = n + 1 < dateIdx.length ? headerStart[n + 1] : lines.length
    let start = afterDate[n]
    if (linkedinFormat && start < end && looksLikeLocation(lines[start])) {
      location = location || clean(lines[start])
      start++
    }
    const highlights: string[] = []
    for (let i = start; i < end; i++) {
      const raw = lines[i]
      const text = stripBullet(clean(raw))
      if (!text || /^page \d+ of \d+$/i.test(text)) continue
      if (isBullet(raw) || !highlights.length) highlights.push(text)
      else highlights[highlights.length - 1] = `${highlights[highlights.length - 1]} ${text}`
    }
    if (!position && !company) return
    entries.push({
      company,
      position,
      startDate: range.start,
      endDate: range.end,
      current: range.current,
      location,
      highlights: highlights.slice(0, 6).map((h) => (h.length > 300 ? `${h.slice(0, 297)}…` : h)),
    })
  })
  return entries
}

function emptyEducation(): ImportedEducation {
  return { institution: "", degree: "", department: "", startYear: "", endYear: "", cgpa: "" }
}

function departmentFrom(degree: string) {
  const inMatch = degree.match(/\b(?:in|of)\s+([A-Z][\w &/-]+)$/)
  if (inMatch && !/^(Science|Arts|Business|Engineering)$/i.test(inMatch[1].trim())) return inMatch[1].trim()
  const comma = degree.split(/\s*,\s*/)
  if (comma.length > 1) return comma[comma.length - 1].trim()
  return ""
}

function parseEducation(lines: string[]): ImportedEducation[] {
  const entries: ImportedEducation[] = []
  let current: ImportedEducation | null = null
  const start = () => {
    current = emptyEducation()
    entries.push(current)
    return current
  }

  for (const raw of lines) {
    let line = stripBullet(clean(raw))
    if (!line || /^page \d+ of \d+$/i.test(line)) continue

    let cgpa = ""
    const gpa = line.match(/\b(?:c?gpa|cgpa)\b\s*[:\-]?\s*(\d(?:\.\d{1,2})?)(?:\s*\/\s*4(?:\.0+)?)?/i)
    if (gpa && Number(gpa[1]) <= 4) {
      cgpa = Number(gpa[1]).toFixed(2)
      line = clean(line.replace(gpa[0], ""))
    }

    let startYear = ""
    let endYear = ""
    const range = line.match(/\(?\s*(?:[A-Za-z]{3,9}\.?\s+)?(\d{4})\s*(?:-|–|—|to)\s*(?:[A-Za-z]{3,9}\.?\s+)?(\d{4}|present|current|expected\s+\d{4})\s*\)?/i)
    if (range) {
      startYear = range[1]
      const endDigits = range[2].match(/\d{4}/)
      endYear = endDigits ? endDigits[0] : ""
      line = clean(line.replace(range[0], ""))
    } else {
      const single = line.match(/\b(?:expected|class of|graduat(?:ed|ing|ion)?:?|batch)?\s*\(?((?:19|20)\d{2})\)?/i)
      if (single && /(19|20)\d{2}/.test(single[1])) {
        endYear = single[1]
        line = clean(line.replace(single[0], ""))
      }
    }
    line = line.replace(/[\s·|,–—-]+$/g, "").replace(/^[\s·|,–—-]+/g, "").trim()

    const isDegree = DEGREE_RE.test(line)
    const isInstitution = INSTITUTION_RE.test(line)
    let target = current as ImportedEducation | null

    if (line && isDegree && isInstitution) {
      // "BS Computer Science, FAST NUCES" or "BBA at IoBM"
      const pieces = line.split(/\s*(?:,|\||—|–|\s-\s|\bat\b|\bfrom\b)\s*/i).filter(Boolean)
      const inst = pieces.find((p) => INSTITUTION_RE.test(p) && !DEGREE_RE.test(p)) || pieces.find((p) => INSTITUTION_RE.test(p)) || ""
      const deg = pieces.filter((p) => p !== inst).join(", ") || line
      target = start()
      target.institution = inst
      target.degree = deg
    } else if (line && isDegree) {
      if (!target || target.degree) target = start()
      target.degree = line
    } else if (line && isInstitution) {
      if (!target || target.institution) target = start()
      target.institution = line.replace(/,\s*\p{Lu}[\p{L}]+$/u, "")
    } else if (!line && target) {
      // Only years or a GPA on this line: they belong to the entry above.
    } else if (line && target && !target.degree && !target.institution) {
      target.institution = line
    } else {
      // Descriptions, coursework and honours are not stored on the profile.
    }

    if (target) {
      if (startYear && !target.startYear) target.startYear = startYear
      if (endYear && !target.endYear) target.endYear = endYear
      if (cgpa && !target.cgpa) target.cgpa = cgpa
    }
  }

  return entries
    .filter((e) => e.institution || e.degree)
    .map((e) => {
      const degree = e.degree.replace(/\s+-\s+/g, " - ")
      return { ...e, degree, department: departmentFrom(degree) }
    })
}

/** LinkedIn's sidebar (Contact, Top Skills, Languages, Certifications) sits before the name. */
function parseLinkedinTop(header: string[], sections: Section[]) {
  const mainIndex = sections.findIndex((s) => s.kind === "summary" || s.kind === "experience" || s.kind === "education")
  const sidebar = mainIndex === -1 ? sections : sections.slice(0, mainIndex)
  const last = sidebar[sidebar.length - 1]
  // The block that runs into "Summary"/"Experience" ends with: name, headline (1–2 lines), location.
  let block = last ? last.lines : header
  let consumed: string[] = []
  if (last) {
    const keep = last.kind === "skills" ? 3 : last.kind === "languages" ? block.filter((l) => /\(.*\)/.test(l)).length : 0
    if (last.kind === "languages") {
      const firstName = block.findIndex((l) => !/\(.*\)/.test(l))
      consumed = firstName === -1 ? block : block.slice(0, firstName)
      block = firstName === -1 ? [] : block.slice(firstName)
    } else if (keep) {
      consumed = block.slice(0, Math.min(keep, Math.max(0, block.length - 2)))
      block = block.slice(consumed.length)
    } else if (last.kind === "certifications" || last.kind === "other" || last.kind === "contact") {
      const window = block.slice(-4)
      const nameAt = window.findIndex((l) => looksLikeName(l))
      const offset = block.length - window.length + (nameAt === -1 ? 0 : nameAt)
      consumed = block.slice(0, offset)
      block = block.slice(offset)
    }
    last.lines = consumed
  }
  block = block.map(clean).filter((l) => l && !/^page \d+ of \d+$/i.test(l))
  let location = ""
  if (block.length > 1 && looksLikeLocation(block[block.length - 1])) location = block.pop()!
  const name = block.find((l) => looksLikeName(l)) || block[0] || ""
  const headline = block.slice(block.indexOf(name) + 1).join(" ")
  return { name, headline, location }
}

/** Plain text of a CV → structured suggestions. */
export function parseCvText(input: string): ParsedCv {
  const text = input.replace(/\r\n?/g, "\n").replace(/\f/g, "\n")
  const rawLines = text
    .split("\n")
    .map((l) => l.replace(/\u00a0/g, " ").replace(/\s+$/g, ""))
    .filter((l) => l.trim() && !/^\s*page \d+ of \d+\s*$/i.test(l))
  const linkedinFormat = /\(LinkedIn\)/.test(text) || (/^\s*Top Skills\s*$/im.test(text) && /^\s*Contact\s*$/im.test(text))

  const { header, sections } = splitSections(rawLines)
  const email = text.match(EMAIL_RE)?.[0] || ""
  const contactText = [header.join("\n"), ...sections.filter((s) => s.kind === "contact").map((s) => s.lines.join("\n"))].join("\n")
  const phone = findPhone(contactText) || findPhone(text.split("\n").slice(0, 15).join("\n"))
  const links = findLinks(text)

  let name = ""
  let headline = ""
  if (linkedinFormat) {
    const top = parseLinkedinTop(header, sections)
    name = top.name
    headline = top.headline
  } else {
    const candidates = header.map(clean).filter(Boolean)
    const nameLine = candidates.find((l) => looksLikeName(l)) || candidates.find((l) => !isContactLine(l) && l.split(" ").length <= 5) || ""
    name = nameLine
    const after = candidates.slice(candidates.indexOf(nameLine) + 1)
    headline =
      after.find((l) => !isContactLine(l) && !looksLikeLocation(l) && l.length <= 120 && !/^(curriculum vitae|resume|cv)$/i.test(l)) || ""
  }
  if (name && name === name.toUpperCase()) name = titleCase(name)

  const pick = (kind: SectionKind) => sections.filter((s) => s.kind === kind).flatMap((s) => s.lines)
  const summary = pick("summary").map((l) => stripBullet(clean(l))).filter(Boolean).join(" ")

  return {
    name,
    headline,
    summary,
    email,
    phone,
    linkedin: links.linkedin,
    github: links.github,
    portfolio: links.portfolio,
    skills: parseSkills(pick("skills")),
    education: parseEducation(pick("education")),
    experience: parseExperience(pick("experience"), linkedinFormat),
    linkedinFormat,
  }
}
