/**
 * A profile link worth showing an employer. Sample values from placeholders
 * ("linkedin.com/in/your-name", "github.com/your-username") and bare domains with no
 * profile path were shown as real links on candidate cards.
 */
export function realProfileLink(value: string | null | undefined): string | null {
  const raw = (value || "").trim()
  if (!raw) return null
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)
  } catch {
    return null
  }
  if (!url.hostname.includes(".")) return null
  const path = url.pathname.replace(/\/+$/, "")
  if (/(^|\.)(linkedin\.com|github\.com)$/i.test(url.hostname) && (!path || path === "/in")) return null
  if (/your-?(name|username|profile|handle)|example|placeholder|^\/in\/(name|username)$/i.test(path)) return null
  return url.toString()
}
