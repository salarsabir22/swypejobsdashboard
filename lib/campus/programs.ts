/**
 * One label per programme, however it was typed (QA metrics: "BBA shows 0 apps" because
 * "BBA", "bba" and "Bachelor of Business Administration (BBA)" were three buckets).
 */
const KNOWN: [RegExp, string][] = [
  [/\bbachelor(s)? of business administration\b|\bb\.?\s?b\.?\s?a\b/i, "BBA"],
  [/\bmaster(s)? of business administration\b|\bm\.?\s?b\.?\s?a\b/i, "MBA"],
  [/\bbachelor(s)? of science in computer science\b|\bbs\s?cs\b/i, "BSCS"],
  [/\bbachelor(s)? of science in accounting (and|&) finance\b|\bbs\s?af\b/i, "BSAF"],
]

export function programLabel(raw: string | null | undefined): string | null {
  const value = (raw || "").replace(/\s+/g, " ").trim()
  if (!value) return null
  // "Something (ABC)" → ABC when the bracket holds an acronym.
  const bracket = value.match(/\(([A-Za-z&.\s]{2,10})\)\s*$/)
  if (bracket) {
    const acronym = bracket[1].replace(/[.\s]/g, "").toUpperCase()
    if (/^[A-Z&]{2,8}$/.test(acronym)) return acronym
  }
  for (const [pattern, label] of KNOWN) if (pattern.test(value)) return label
  // A bare acronym typed in any case.
  if (/^[A-Za-z]{2,6}$/.test(value)) return value.toUpperCase()
  return value
}
