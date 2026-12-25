/** Light/Dark switch for the logged-in app (DEV-89). Light is the default. */
export type Theme = "light" | "dark"

export const THEME_KEY = "swypejobs:theme"

/** Sign-in, onboarding, legal and partner pages keep the light brand look. */
const ALWAYS_LIGHT =
  "^/($|(login|signup|forgot-password|reset-password|university|auth|invite|iobm|onboarding|pricing|privacy|terms)(/|$))"

export function pathAllowsDark(pathname: string) {
  return !new RegExp(ALWAYS_LIGHT).test(pathname)
}

export function readTheme(): Theme {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light"
  } catch {
    return "light"
  }
}

/** Runs in <head> before the page paints, so a dark page never flashes white first. */
export const THEME_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(THEME_KEY)})==="dark"&&!new RegExp(${JSON.stringify(ALWAYS_LIGHT)}).test(location.pathname))document.documentElement.classList.add("dark")}catch(e){}`
