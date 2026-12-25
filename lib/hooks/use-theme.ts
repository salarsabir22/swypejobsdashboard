"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { pathAllowsDark, readTheme, THEME_KEY, type Theme } from "@/lib/theme"

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

export function useTheme() {
  const theme = useSyncExternalStore<Theme>(subscribe, readTheme, () => "light")
  const setTheme = useCallback((next: Theme) => {
    try {
      window.localStorage.setItem(THEME_KEY, next)
    } catch {
      // Private mode: the choice can't be kept.
    }
    listeners.forEach((listener) => listener())
  }, [])
  return { theme, setTheme }
}

/** Keeps <html class="dark"> right as the theme or the page changes. */
export function ThemeSync() {
  const { theme } = useTheme()
  const pathname = usePathname()
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark" && pathAllowsDark(pathname))
  }, [theme, pathname])
  return null
}
