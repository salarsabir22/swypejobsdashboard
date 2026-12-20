import { cn } from "@/lib/utils"

/** The same short rules on the room list and at the top of every room. */
export function RoomRules({ className }: { className?: string }) {
  return (
    <p className={cn("border-sj-lav-line bg-sj-lav-2 px-4 py-3 text-[0.8125rem] leading-relaxed text-sj-ink-2", className)}>
      <strong className="font-semibold text-sj-ink">Room rules.</strong> Be kind, no job spam, and don’t share someone else’s contact details.
    </p>
  )
}
