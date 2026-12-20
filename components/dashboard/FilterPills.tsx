import Link from "next/link"
import { cn } from "@/lib/utils"

export type FilterPill = { id: string; label: string; count?: number; href: string }

/** Link-based filter row ("All · 7"), so the choice lives in the URL and works without JavaScript. */
export function FilterPills({ label, items, current }: { label: string; items: FilterPill[]; current: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const active = item.id === current
        return (
          <Link
            key={item.id}
            href={item.href}
            scroll={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm transition-colors sm:min-h-9",
              active
                ? "border-sj-ink bg-sj-ink font-semibold text-white"
                : "border-sj-line bg-white font-medium text-sj-ink-2 hover:border-sj-line-2 hover:text-sj-ink"
            )}
          >
            {item.label}
            {item.count === undefined ? null : <span className="ml-1.5 tabular-nums">· {item.count}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
