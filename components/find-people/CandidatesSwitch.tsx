import Link from "next/link"
import { cn } from "@/lib/utils"

const ITEMS = [
  { id: "applicants", label: "Applicants", href: "/discover" },
  { id: "find", label: "Find people", href: "/find-people" },
] as const

/** Switch between people who applied and people who can be invited. */
export function CandidatesSwitch({ current, className }: { current: (typeof ITEMS)[number]["id"]; className?: string }) {
  return (
    <nav aria-label="Candidates" className={cn("inline-flex gap-1 rounded-full border border-sj-line bg-white p-1", className)}>
      {ITEMS.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          aria-current={item.id === current ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-full px-4 text-sm transition-colors sm:min-h-8",
            item.id === current ? "bg-sj-ink font-semibold text-white" : "font-medium text-sj-ink-2 hover:bg-sj-lav-2 hover:text-sj-ink"
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  )
}
