/**
 * Terms of Service are published in this app at /terms (DEV-60). The Privacy Policy still
 * lives on the marketing site; /privacy redirects there. Bump LEGAL_VERSION whenever either
 * changes: signup records the version each person agreed to.
 */
export const MARKETING_ORIGIN = process.env.NEXT_PUBLIC_MARKETING_URL || "https://swypejobs.app"
export const TERMS_URL = "/terms"
export const PRIVACY_URL = `${MARKETING_ORIGIN}/privacy`
/** Date the current Terms and Privacy Policy were last updated. */
export const LEGAL_VERSION = "2026-12-24"
