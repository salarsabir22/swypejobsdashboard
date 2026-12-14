"use client"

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
  return (
    <nav aria-label="Career center" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm transition-colors",
              active
                ? "bg-sj-ink font-semibold text-white"
                : "border border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink"
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
