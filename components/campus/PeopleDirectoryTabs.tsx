import Link from "next/link"
import { campusQueryHref } from "@/lib/campus/reports"
import type { CampusSnapshot } from "@/lib/campus/types"
import type { CampusDirectoryKind } from "@/lib/campus/directory"
import { cn } from "@/lib/utils"

const TABS: { id: CampusDirectoryKind; label: string; href: string }[] = [
  { id: "students", label: "Students", href: "/campus/people?kind=students" },
  { id: "alumni", label: "Alumni", href: "/campus/people?kind=alumni" },
  { id: "groups", label: "Groups", href: "/campus/people/groups" },
  { id: "employers", label: "Employers", href: "/campus/employers" },
]

export function PeopleDirectoryTabs({
  active,
  snapshot,
  counts,
}: {
  active: CampusDirectoryKind
  snapshot: Pick<CampusSnapshot, "access" | "period">
  counts?: Partial<Record<CampusDirectoryKind, number>>
}) {
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" aria-label="People">
      {TABS.map((tab) => {
        const selected = active === tab.id
        const count = counts?.[tab.id]
        return (
          <Link
            key={tab.id}
            href={campusQueryHref(tab.href, snapshot)}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-pre rounded-full px-3.5 text-sm transition-colors sm:min-h-9",
              selected
                ? "bg-sj-ink font-semibold text-white"
                : "border border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink"
            )}
          >
            {tab.label}
            {typeof count === "number" ? <span className="tabular-nums"> · {count.toLocaleString()}</span> : null}
          </Link>
        )
      })}
    </nav>
  )
}
