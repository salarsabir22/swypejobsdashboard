import Link from "next/link"
import { Check, Circle } from "lucide-react"
import type { CompletenessItem } from "@/lib/profile/completeness"
import { Card, CardContent } from "@/components/ui/card"

export function CompletenessCard({
  percent,
  items,
  weights,
}: {
  percent: number
  items: CompletenessItem[]
  /** When given, every item is listed, done or not, with what each missing one adds. */
  weights?: Readonly<Record<string, number>>
}) {
  const remaining = items.filter((item) => !item.done).slice(0, 3)

  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex items-end justify-between gap-2">
          <p className="text-[0.875rem] font-medium text-muted-foreground">Profile strength</p>
          <p className="text-[2rem] font-semibold leading-none tabular-nums tracking-[-0.05em]">{percent}%</p>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-sj-lav">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sj-violet to-sj-violet transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
        {weights ? (
          <ul className="space-y-1 text-sm">
            {items.map((item) => {
              const adds = weights[item.id] || 0
              return (
                <li key={item.id}>
                  {item.done ? (
                    <span className="flex min-h-8 items-center gap-2.5 text-sj-ink-2">
                      <Check className="size-4 shrink-0 text-sj-green" strokeWidth={2.5} aria-hidden />
                      <span>
                        {item.label}
                        <span className="sr-only"> (done)</span>
                      </span>
                    </span>
                  ) : (
                    <Link href={item.href} className="flex min-h-11 items-center gap-2.5 font-semibold text-sj-ink hover:underline sm:min-h-8">
                      <Circle className="size-4 shrink-0 text-sj-line-2" aria-hidden />
                      <span className="flex-1">{item.label}</span>
                      {adds ? <span className="tabular-nums text-sj-violet-deep">+{adds}%</span> : null}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        ) : remaining.length === 0 ? (
          <p className="text-[0.8125rem] text-muted-foreground">Your profile is complete.</p>
        ) : (
          <ul className="space-y-2">
            {remaining.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-2 text-[0.8125rem]"
              >
                <span className="truncate text-foreground">{item.label}</span>
                <Link href={item.href} className="shrink-0 font-semibold text-primary hover:underline">
                  Add
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
