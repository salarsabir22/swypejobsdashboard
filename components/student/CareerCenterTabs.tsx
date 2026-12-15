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
    // Phones: the row scrolls sideways; the fade on the right shows there is more.
    <nav
      aria-label="Career center"
      className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:[mask-image:none]"
    >
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm transition-colors sm:min-h-9",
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
