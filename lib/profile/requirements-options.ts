/** Client-safe gender options for the mandatory profile field. */

export const GENDER_OPTIONS = [
  { id: "woman", label: "Woman" },
  { id: "man", label: "Man" },
  { id: "non_binary", label: "Non-binary" },
  { id: "prefer_not_to_say", label: "Prefer not to say" },
] as const

export type GenderId = (typeof GENDER_OPTIONS)[number]["id"]

const GENDER_IDS = new Set<string>(GENDER_OPTIONS.map((row) => row.id))

/** Accepts legacy spellings ("nonbinary") too. */
export function normalizeGender(value: unknown): GenderId | null {
  if (typeof value !== "string") return null
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, "_")
  if (v === "nonbinary") return "non_binary"
  if (v === "female") return "woman"
  if (v === "male") return "man"
  return GENDER_IDS.has(v) ? (v as GenderId) : null
}
