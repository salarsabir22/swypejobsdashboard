import { beforeEach, describe, expect, it } from "vitest"
import { pathAllowsDark, readTheme, THEME_KEY, THEME_SCRIPT } from "./theme"

describe("theme", () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.classList.remove("dark")
  })

  it("is dark only inside the app", () => {
    for (const path of ["/", "/login", "/signup", "/onboarding", "/onboarding/x", "/iobm", "/terms"]) expect(pathAllowsDark(path)).toBe(false)
    for (const path of ["/dashboard", "/campus/events", "/profile/details", "/candidates/1"]) expect(pathAllowsDark(path)).toBe(true)
  })

  it("starts light and remembers dark", () => {
    expect(readTheme()).toBe("light")
    window.localStorage.setItem(THEME_KEY, "dark")
    expect(readTheme()).toBe("dark")
  })

  it("applies the saved theme before paint, but not on light-only pages", () => {
    window.localStorage.setItem(THEME_KEY, "dark")
    window.history.pushState({}, "", "/login")
    new Function(THEME_SCRIPT)()
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    window.history.pushState({}, "", "/dashboard")
    new Function(THEME_SCRIPT)()
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })
})
