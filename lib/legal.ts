/** The published policies live on the marketing site. Bump the version when either changes. */
export const MARKETING_ORIGIN = process.env.NEXT_PUBLIC_MARKETING_URL || "https://swypejobs.app"
export const TERMS_URL = `${MARKETING_ORIGIN}/terms`
export const PRIVACY_URL = `${MARKETING_ORIGIN}/privacy`
/** Date the current Terms and Privacy Policy were last updated. */
export const LEGAL_VERSION = "2026-11-19"
