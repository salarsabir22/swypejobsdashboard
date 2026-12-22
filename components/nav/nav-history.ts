/** The last two in-app pages of this tab, so Back links can return to where the user came from. */
const CURRENT = "sj:nav-current"
const PREVIOUS = "sj:nav-previous"

function here() {
  return window.location.pathname + window.location.search
}

/** Call on every page change. */
export function recordNavigation() {
  try {
    const now = here()
    const stored = sessionStorage.getItem(CURRENT)
    if (stored === now) return
    if (stored) sessionStorage.setItem(PREVIOUS, stored)
    sessionStorage.setItem(CURRENT, now)
  } catch {
    // Storage can be blocked (private mode); Back links then use their fixed page.
  }
}

/** The in-app page the user was on before this one, or null. */
export function previousPage(): string | null {
  try {
    const now = here()
    const stored = sessionStorage.getItem(CURRENT)
    // Works whether or not recordNavigation() has already run for this page.
    const prev = stored && stored !== now ? stored : sessionStorage.getItem(PREVIOUS)
    return prev && prev !== now && prev.startsWith("/") && !prev.startsWith("//") ? prev : null
  } catch {
    return null
  }
}
