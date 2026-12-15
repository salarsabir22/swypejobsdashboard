const SCAM = [
  /upfront fee/i,
  /registration fee/i,
  /\bcrypto\b/i,
  /bitcoin/i,
  /\bmlm\b/i,
  /pyramid/i,
  /whatsapp only/i,
  /send (your )?(ssn|nid|cnic|bank details|credit card)/i,
  /guaranteed (income|\$)/i,
  /\$\s?10,?000\s*\/\s*(week|day)/i,
  /work from home guaranteed/i,
]

const DISCRIM = [
  /only (males?|females?|men|women)\b/i,
  /no pregnan/i,
  /must be (under|over) \d+/i,
  /native speaker only/i,
  /(no|not for) (foreigners|immigrants)/i,
]

// Placeholder and seed text. "test" alone is not enough: "QA / Test Engineer" and "write test cases" are real.
const TEST_MARKERS = [
  /\btest(ing)?\s+(listing|job|post|role)\b/i,
  /\btest\s+test\b/i,
  /\bdo not apply\b/i,
  /\bdummy\b/i,
  /\blorem ipsum\b/i,
  /\basdf/i,
  /\bplaceholder\b/i,
  /\bignore this\b/i,
  /\bblah\b/i,
  /\bpilot seed\b/i,
  /\bseed (data|listing|role)\b/i,
  /\bsample listing for demos\b/i, // scripts/seed-sample-data.mjs
]

/** True when text reads like keyboard mashing rather than words ("bkkkkkkk", "dgd gd dg", one 60-letter run). */
export function looksLikeGibberish(text: string | null | undefined) {
  const raw = (text || "").replace(/https?:\/\/\S+/g, " ")
  if (!raw.trim()) return false
  // The same letter 5+ times in a row ("bkkkkkkk") never happens in real copy.
  if (/([a-z])\1{4,}/i.test(raw)) return true
  // A 30+ character run with no space that is not a link.
  if (/[^\s/]{30,}/.test(raw)) return true
  const words = raw.toLowerCase().match(/[a-z]+/g) || []
  if (words.length < 5) return false
  // Real copy has vowels; mashing ("dgd gd dg") mostly does not. Short acronyms (SQL, FMCG) are rare enough.
  const longish = words.filter((w) => w.length >= 2)
  const noVowel = longish.filter((w) => !/[aeiouy]/.test(w)).length
  if (longish.length >= 5 && noVowel / longish.length > 0.35) return true
  // The same few words over and over.
  if (words.length >= 12 && new Set(words).size / words.length < 0.3) return true
  return false
}

export function isTestListing(text: string | null | undefined) {
  return TEST_MARKERS.some((r) => r.test(text || ""))
}

export function jobFlags(text: string) {
  const flags: string[] = []
  if (SCAM.some((r) => r.test(text))) flags.push("scam_language")
  if (DISCRIM.some((r) => r.test(text))) flags.push("discriminatory")
  if (isTestListing(text)) flags.push("test_listing")
  if (looksLikeGibberish(text)) flags.push("gibberish")
  return flags
}

/**
 * 0–100: how ready a listing is for students. Length only counts when the text is real words,
 * so keyboard mashing no longer scores 90; test/seed text and gibberish are capped low.
 */
export function jobQualityScore(job: {
  title?: string | null
  description?: string | null
  salary_min?: number | null
  salary_max?: number | null
  required_skills?: string[] | null
  location?: string | null
}) {
  const desc = job.description?.trim() || ""
  const text = `${job.title || ""} ${desc}`
  const gibberish = looksLikeGibberish(desc)
  const test = isTestListing(text)
  const pay = Math.max(job.salary_min || 0, job.salary_max || 0)

  let score = 30
  if (!gibberish) {
    const words = desc.split(/\s+/).filter(Boolean).length
    if (words >= 25) score += 15
    if (words >= 60) score += 10
    if (/(^|\n)\s*[-•*]|\n\s*\n/.test(desc)) score += 5 // bullets or paragraphs: someone structured it
  }
  if (pay >= 1000) score += 20
  if ((job.required_skills || []).length) score += 10
  if (job.location) score += 5
  if (pay > 0 && pay < 1000) score -= 10 // "80" a month is a typo or a test, not a salary

  if (test) score = Math.min(score, 10)
  if (gibberish) score = Math.min(score, 15)
  return Math.max(0, Math.min(100, score))
}

/** Pay under 1,000 (PKR a month) is almost always a typo or a test value. */
export function salaryLooksWrong(job: { salary_min?: number | null; salary_max?: number | null }) {
  const pay = Math.max(job.salary_min || 0, job.salary_max || 0)
  return pay > 0 && pay < 1000
}

export function employerRisk(opts: {
  website?: string | null
  description?: string | null
  createdAt?: string | null
  reportCount?: number
  email?: string | null
}) {
  let score = 10
  const reasons: string[] = []
  if (!opts.website) {
    score += 20
    reasons.push("No website")
  }
  if (!opts.description || opts.description.length < 40) {
    score += 15
    reasons.push("Thin company profile")
  }
  if (opts.createdAt && Date.now() - new Date(opts.createdAt).getTime() < 7 * 86400000) {
    score += 15
    reasons.push("New domain / new account")
  }
  const email = (opts.email || "").toLowerCase()
  if (/@(gmail|yahoo|hotmail|outlook|icloud)\./.test(email)) {
    score += 25
    reasons.push("Free email")
  }
  if ((opts.reportCount || 0) > 0) {
    score += Math.min(30, opts.reportCount! * 10)
    reasons.push("Previous flags")
  }
  return { score: Math.min(100, score), reasons }
}
