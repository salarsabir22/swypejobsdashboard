"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

const TABS = [
  { href: "/career-office", label: "Overview" },
  { href: "/announcements", label: "Notices" },
  { href: "/events", label: "Events" },
  { href: "/appointments", label: "Advising" },
  { href: "/opportunities", label: "Study abroad" },
  { href: "/internships", label: "Internship credit" },
  { href: "/calendar", label: "Calendar" },
]

/** Tabs under the "Career center" title on every student career-center page. */
export function CareerCenterTabs({ alumni = false }: { alumni?: boolean }) {
  const pathname = usePathname()
  const tabs = alumni ? [...TABS, { href: "/mentorship", label: "Mentorship" }] : TABS
  const navRef = useRef<HTMLElement>(null)

  // Phones: bring the open tab into view. "Calendar" used to start hidden past the right edge.
  useEffect(() => {
    const nav = navRef.current
    const current = nav?.querySelector<HTMLElement>("[aria-current=page]")
    if (nav && current) nav.scrollLeft = current.offsetLeft - nav.offsetLeft - (nav.clientWidth - current.offsetWidth) / 2
  }, [pathname])

  return (
    // Phones: the row scrolls sideways; the fade on the right shows there is more.
    <nav
      ref={navRef}
      aria-label="Career center"
      className="flex gap-5 overflow-x-auto border-b border-sj-line [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center border-b-2 text-sm transition-colors focus-visible:outline-offset-[-2px]",
              active
                ? "border-sj-violet font-semibold text-sj-ink"
                : "border-transparent font-medium text-sj-muted hover:border-sj-line-2 hover:text-sj-ink"
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
