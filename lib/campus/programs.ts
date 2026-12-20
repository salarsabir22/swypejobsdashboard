/**
 * One label per programme, however it was typed (QA metrics: "BBA shows 0 apps" because
 * "BBA", "bba" and "Bachelor of Business Administration (BBA)" were three buckets).
 */
const KNOWN: [RegExp, string][] = [
  [/\bbachelor(s)? of business administration\b|\bb\.?\s?b\.?\s?a\b/i, "BBA"],
  [/\bmaster(s)? of business administration\b|\bm\.?\s?b\.?\s?a\b/i, "MBA"],
  [/\b(bachelor(s)? of science|b\.?\s?s\.?c?\.?)(\s(in|of))?\s(\(?)computer sciences?\b|\bbs\s?cs\b/i, "BSCS"],
  [/\b(bachelor(s)? of science|b\.?\s?s\.?c?\.?)(\s(in|of))?\saccounting\s?(and|&)\s?finance\b|\bbs\s?af\b/i, "BSAF"],
  [/\b(bachelor(s)? of science|b\.?\s?s\.?c?\.?)(\s(in|of))?\ssoftware engineering\b|\bbs\s?se\b/i, "BSSE"],
  [/\b(master(s)? of science|m\.?\s?s\.?c?\.?)(\s(in|of))?\scomputer sciences?\b|\bms\s?cs\b/i, "MSCS"],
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
