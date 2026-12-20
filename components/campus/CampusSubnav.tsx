"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { campusNavForRole, campusPathActive } from "@/lib/campus/nav"
import { cn } from "@/lib/utils"

/** The row of sub-page links under a CDC page title (Review → Approvals, Pending, Jobs …). */
export function CampusSubnav({ staffRole, grants }: { staffRole?: string | null; grants?: string[] | null }) {
  const pathname = usePathname()
  const search = useSearchParams()?.toString() ?? ""
  const items = campusNavForRole(staffRole, grants)

  let parent: (typeof items)[number] | null = null
  let best = -1
  for (const item of items) {
    for (const link of [item, ...(item.children || [])]) {
      const path = link.href.split("?")[0]
      if (campusPathActive(pathname, link.href, search) && path.length > best) {
        best = path.length
        parent = item
      }
    }
  }
  // People pages render their own tabs with counts (PeopleDirectoryTabs).
  if (parent?.href === "/campus/people") return null
  const links = parent?.children || []
  if (links.length < 2) return null

  return (
    <nav aria-label={`${parent?.label} pages`} className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {links.map((link) => {
        const active = campusPathActive(pathname, link.href, search)
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-sm transition-colors sm:min-h-9",
              active
                ? "bg-sj-lav font-semibold text-sj-violet-deep ring-1 ring-inset ring-sj-lav-line"
                : "border border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-lav-line hover:bg-sj-lav-2 hover:text-sj-violet-deep"
            )}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
