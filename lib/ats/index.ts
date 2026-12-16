/**
 * Import job postings from an employer's ATS (Integrations tab, Dec 2026).
 *
 * Greenhouse and Workday both publish their public job boards as JSON, so no API key is
 * needed: the employer gives us their board (a Greenhouse board token, or their Workday
 * careers-site URL) and picks a posting. Only those two hosts are ever fetched; anything
 * else is rejected, so this can't be used to make the server fetch arbitrary pages.
 * FlowHCM has no public job board API; it stays manual until we have partner access.
 */
import { PAKISTANI_CITIES } from "@/lib/pakistan-cities"

export type AtsProvider = "greenhouse" | "workday"

export type AtsListing = { id: string; title: string; location: string | null; posted: string | null }

export type AtsJob = {
  title: string
  description: string
  location: string | null
  is_remote: boolean
  is_hybrid: boolean
  job_type: "internship" | "full_time" | "part_time" | "contract"
  source_url: string | null
}

export class AtsError extends Error {}

const TIMEOUT_MS = 12_000

async function getJson(url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", "Content-Type": "application/json", ...(init?.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
    redirect: "error",
  }).catch(() => null)
  if (!res) throw new AtsError("Couldn't reach the job board. Check the address and try again.")
  if (res.status === 404) throw new AtsError("No job board found at that address.")
  if (!res.ok) throw new AtsError(`The job board answered with an error (${res.status}).`)
  return res.json()
}

/** Greenhouse descriptions arrive as escaped HTML; Workday's as HTML. The job form takes plain text. */
export function htmlToText(html: string) {
  const decoded = html
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
  return decoded
    .replace(/<\s*(br|\/p|\/div|\/h\d|\/li)\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .split("\n")
    .map((line) => line.trim())
    .join("\n")
    .trim()
    .slice(0, 8000)
}

function guessType(...hints: Array<string | null | undefined>): AtsJob["job_type"] {
  const text = hints.filter(Boolean).join(" ").toLowerCase()
  if (/\bintern(ship)?\b|\btrainee\b/.test(text)) return "internship"
  if (/part[\s-]?time/.test(text)) return "part_time"
  if (/\bcontract(or)?\b|\btemporary\b|\bfixed[\s-]term\b/.test(text)) return "contract"
  return "full_time"
}

function placeFrom(raw: string | null | undefined) {
  const text = (raw || "").trim()
  const lower = text.toLowerCase()
  const city = PAKISTANI_CITIES.find((c) => lower.includes(c.toLowerCase()))
  return {
    location: city || text || null,
    is_remote: /\bremote\b/.test(lower) && !/\bhybrid\b/.test(lower),
    is_hybrid: /\bhybrid\b/.test(lower),
  }
}

// ── Greenhouse ───────────────────────────────────────────────────────────────

/** Accepts "acme", "boards.greenhouse.io/acme", "job-boards.greenhouse.io/acme/jobs/123". */
export function greenhouseBoard(input: string) {
  const value = input.trim()
  const fromUrl = value.match(/greenhouse\.io\/(?:embed\/job_board\?for=)?([a-z0-9_-]+)/i)?.[1]
  const token = (fromUrl || value).toLowerCase()
  if (!/^[a-z0-9_-]{2,80}$/.test(token)) {
    throw new AtsError("Enter your Greenhouse board name, e.g. acme from boards.greenhouse.io/acme.")
  }
  return token
}

type GreenhouseJob = {
  id: number
  title: string
  location?: { name?: string } | null
  updated_at?: string
  absolute_url?: string
  content?: string
}

async function greenhouseList(source: string): Promise<AtsListing[]> {
  const token = greenhouseBoard(source)
  const data = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`)) as { jobs?: GreenhouseJob[] }
  return (data.jobs || []).slice(0, 200).map((j) => ({
    id: String(j.id),
    title: j.title,
    location: j.location?.name || null,
    posted: j.updated_at || null,
  }))
}

async function greenhouseJob(source: string, id: string): Promise<AtsJob> {
  const token = greenhouseBoard(source)
  if (!/^\d{1,20}$/.test(id)) throw new AtsError("That posting id isn't valid.")
  const j = (await getJson(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs/${id}`)) as GreenhouseJob
  return {
    title: j.title,
    description: htmlToText(j.content || ""),
    ...placeFrom(j.location?.name),
    job_type: guessType(j.title),
    source_url: j.absolute_url || null,
  }
}

// ── Workday ──────────────────────────────────────────────────────────────────

/** "https://acme.wd5.myworkdayjobs.com/en-US/Careers" → host acme.wd5.myworkdayjobs.com, tenant acme, site Careers. */
export function workdaySite(input: string) {
  let url: URL
  try {
    url = new URL(input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`)
  } catch {
    throw new AtsError("Paste your Workday careers page address, e.g. https://acme.wd5.myworkdayjobs.com/Careers.")
  }
  const host = url.hostname.toLowerCase()
  const hostMatch = host.match(/^([a-z0-9-]+)\.wd\d{1,3}\.myworkdayjobs\.com$/)
  if (url.protocol !== "https:" || !hostMatch) {
    throw new AtsError("That isn't a Workday careers address. It should end in .myworkdayjobs.com.")
  }
  const parts = url.pathname.split("/").filter(Boolean)
  const site = parts.find((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p) && p !== "wday" && p !== "cxs" && p !== hostMatch[1])
  if (!site || !/^[A-Za-z0-9_-]{1,80}$/.test(site)) {
    throw new AtsError("Include the careers site in the address, e.g. …myworkdayjobs.com/Careers.")
  }
  return { host, tenant: hostMatch[1], site }
}

async function workdayList(source: string): Promise<AtsListing[]> {
  const { host, tenant, site } = workdaySite(source)
  const data = (await getJson(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, {
    method: "POST",
    body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: "" }),
  })) as { jobPostings?: Array<{ title: string; externalPath: string; locationsText?: string; postedOn?: string }> }
  return (data.jobPostings || []).map((j) => ({
    id: j.externalPath,
    title: j.title,
    location: j.locationsText || null,
    posted: j.postedOn || null,
  }))
}

async function workdayJob(source: string, id: string): Promise<AtsJob> {
  const { host, tenant, site } = workdaySite(source)
  if (!/^\/job\/[A-Za-z0-9_\-./%]{1,300}$/.test(id) || id.includes("..")) throw new AtsError("That posting id isn't valid.")
  const data = (await getJson(`https://${host}/wday/cxs/${tenant}/${site}${id}`)) as {
    jobPostingInfo?: { title: string; jobDescription?: string; location?: string; timeType?: string; remoteType?: string; externalUrl?: string }
  }
  const j = data.jobPostingInfo
  if (!j) throw new AtsError("That posting is no longer on the board.")
  const place = placeFrom([j.location, j.remoteType].filter(Boolean).join(" "))
  return {
    title: j.title,
    description: htmlToText(j.jobDescription || ""),
    ...place,
    job_type: guessType(j.title, j.timeType),
    source_url: j.externalUrl || null,
  }
}

export async function listAtsJobs(provider: AtsProvider, source: string) {
  return provider === "greenhouse" ? greenhouseList(source) : workdayList(source)
}

export async function getAtsJob(provider: AtsProvider, source: string, id: string) {
  return provider === "greenhouse" ? greenhouseJob(source, id) : workdayJob(source, id)
}
