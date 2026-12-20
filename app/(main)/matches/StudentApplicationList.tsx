"use client"

import Link from "next/link"
import { cn } from "@/lib/utils"
import { ShowMoreButton, useShowMore } from "@/components/ui/show-more-list"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export type StudentApplicationItem = {
  id: string
  jobHref: string | null
  /** Set once the employer shortlisted the student and a chat exists. */
  chatHref: string | null
  title: string
  company: string | null
  /** City and pay, when the job has them. */
  facts: string
  updated: string
  status: string
}

const STATUS_TONE: Record<string, string> = {
  Applied: "border border-sj-line bg-white text-sj-ink-2",
  Viewed: "bg-sj-amber-bg text-sj-amber",
  Chatting: "bg-sj-lav text-sj-violet-deep",
  Shortlisted: "bg-sj-lav text-sj-violet-deep",
  Interview: "bg-sj-ink text-white",
  Offer: "bg-sj-green-bg text-sj-green",
  Hired: "bg-sj-green-bg text-sj-green",
  Closed: "bg-sj-red-bg text-sj-red",
}

/** What the student can do now. Only stages with an open chat ask for a reply. */
const CHAT_STEP: Record<string, string> = {
  Chatting: "Reply in messages",
  Shortlisted: "Say hello in messages",
  Interview: "Check the interview time",
  Offer: "Reply to the offer",
}

function StatusPill({ status }: { status: string }) {
  return (
    <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", STATUS_TONE[status] ?? STATUS_TONE.Applied)}>
      {status}
    </span>
  )
}

function NextStep({ item }: { item: StudentApplicationItem }) {
  const chatStep = CHAT_STEP[item.status]
  if (chatStep && item.chatHref) {
    return (
      <Link
        href={item.chatHref}
        className="relative z-10 inline-flex min-h-11 items-center text-sm font-semibold text-sj-violet-deep underline-offset-2 hover:underline"
      >
        {chatStep} →
      </Link>
    )
  }
  const text =
    item.status === "Hired"
      ? "You got the job"
      : item.status === "Closed"
        ? "Not moving forward"
        : `Waiting on ${item.company || "the employer"}`
  return <span className="text-sm text-sj-muted">{text}</span>
}

function JobTitle({ item, className }: { item: StudentApplicationItem; className?: string }) {
  return item.jobHref ? (
    <Link href={item.jobHref} className={cn("font-semibold text-sj-ink underline-offset-2 hover:underline", className)}>
      {item.title}
    </Link>
  ) : (
    <span className="font-semibold text-sj-ink">{item.title}</span>
  )
}

export function StudentApplicationList({ items }: { items: StudentApplicationItem[] }) {
  const { shown, remaining, showMore } = useShowMore(items, 10, 10)

  return (
    <div className="space-y-3">
      <div className="hidden overflow-hidden rounded-2xl border border-sj-line bg-white md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col" className="w-[40%]">Job</TableHead>
              <TableHead scope="col">Status</TableHead>
              <TableHead scope="col">Updated</TableHead>
              <TableHead scope="col" className="w-[28%]">Next step</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((item) => (
              <TableRow key={item.id}>
                <th scope="row" className="px-4 py-3 text-left align-middle text-sm font-normal">
                  <JobTitle item={item} className="break-words" />
                  <span className="mt-0.5 block text-[0.8125rem] text-sj-muted">
                    {[item.company, item.facts].filter(Boolean).join(" · ")}
                  </span>
                </th>
                <TableCell>
                  <StatusPill status={item.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-sj-muted">{item.updated}</TableCell>
                <TableCell>
                  <NextStep item={item} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Phones: one card per job. The whole card opens the job; the next step opens the chat. */}
      <ul className="m-0 list-none space-y-2.5 p-0 md:hidden">
        {shown.map((item) => (
          <li key={item.id} className="relative rounded-2xl border border-sj-line bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <JobTitle
                item={item}
                className="min-w-0 break-words after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
              />
              <StatusPill status={item.status} />
            </div>
            <p className="mt-1 text-[0.8125rem] text-sj-muted">
              {[item.company, item.facts, item.updated].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-1.5">
              <NextStep item={item} />
            </div>
          </li>
        ))}
      </ul>

      <ShowMoreButton remaining={remaining} onClick={showMore} className="h-11 rounded-full border border-sj-line" />
    </div>
  )
}
