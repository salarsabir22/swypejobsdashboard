/**
 * Show programme and university names exactly as stored (QA DATA-9). The old title-caser
 * turned "Bachelor of Business Administration (BBA)" into "Bachelor OF Business
 * Administration (bba)". Only whitespace is tidied.
 */
export function formatFeedHeadline(value: string | null | undefined) {
  if (!value) return ""
  return value
    .split(" · ")
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .join(" · ")
}
