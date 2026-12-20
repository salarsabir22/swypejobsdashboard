"use client"

import Link from "next/link"
import { Building2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Card, CardContent } from "@/components/ui/card"
import { ShowMoreButton, ShowMoreList } from "@/components/ui/show-more-list"

export type StudentApplicationItem = {
  id: string
  href: string | null
  title: string
  company: string | null
  logoUrl: string | null
  meta: string
  status: string
}

const STATUS_TONE: Record<string, string> = {
  Applied: "bg-sj-stone text-sj-ink-2",
  Viewed: "bg-sj-amber-bg text-sj-amber",
  Chatting: "bg-sj-lav text-sj-violet-deep",
  Shortlisted: "bg-sj-lav text-sj-violet-deep",
  Interview: "bg-sj-green-bg text-sj-green",
  Offer: "bg-sj-green-bg text-sj-green",
  Hired: "bg-sj-green-bg text-sj-green",
  Closed: "bg-sj-red-bg text-sj-red",
}

const NEXT_STEP: Record<string, string> = {
  Applied: "Waiting for them to review it",
  Viewed: "Viewed, waiting for a decision",
  Chatting: "Reply in messages",
  Shortlisted: "Say hello in messages",
  Interview: "Check the interview time in messages",
  Offer: "Reply to the offer in messages",
  Hired: "You got the job",
  Closed: "Not moving forward. Browse similar jobs",
}

export function StudentApplicationList({ items }: { items: StudentApplicationItem[] }) {
  return (
    <ul className="m-0 list-none space-y-2 p-0">
      <ShowMoreList
        items={items}
        getKey={(item) => item.id}
        initial={6}
        step={6}
        renderItem={(item) => {
          const inner = (
            <Card className={item.href ? "transition-colors hover:border-sj-line-2" : ""}>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sj-stone">
                  {item.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.logoUrl} className="h-full w-full object-cover" alt="" />
                  ) : (
                    <Building2 className="h-5 w-5 text-sj-muted" aria-hidden />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-sj-ink">{item.title}</p>
                  <p className="truncate text-[0.8125rem] text-sj-muted">
                    {[item.company, item.meta].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="hidden shrink-0 text-sm font-medium text-sj-ink-2 md:block">
                  {NEXT_STEP[item.status] ?? ""}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                    STATUS_TONE[item.status] ?? "bg-sj-stone text-sj-ink-2"
                  )}
                >
                  {item.status}
                </span>
              </CardContent>
            </Card>
          )

          return (
            <li>
              {item.href ? (
                <Link href={item.href} className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          )
        }}
        footer={(remaining, showMore) => (
          <li className="pt-1">
            <ShowMoreButton
              remaining={remaining}
              onClick={showMore}
              className="h-10 rounded-full border border-border"
            />
          </li>
        )}
      />
    </ul>
  )
}
