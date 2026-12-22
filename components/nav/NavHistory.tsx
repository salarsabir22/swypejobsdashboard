"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { recordNavigation } from "./nav-history"

/** Remembers the previous in-app page for BackLink. Renders nothing. */
export function NavHistory() {
  const pathname = usePathname()
  useEffect(() => {
    recordNavigation()
  }, [pathname])
  return null
}
