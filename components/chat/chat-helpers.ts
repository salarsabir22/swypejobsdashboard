import { useEffect, useState } from "react"
import { formatPkShortDate, formatPkTime, formatPkWeekdayDateTime, pkDayKey } from "@/lib/datetime"

export function useIsDesktop(query = "(min-width: 1024px)") {
  const [matches, setMatches] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(query)
    const update = () => setMatches(mq.matches)
    update()
    mq.addEventListener("change", update)
    return () => mq.removeEventListener("change", update)
  }, [query])

  return matches
}

export function formatPreviewTime(date?: string | Date | null) {
  if (!date) return ""
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return ""
  const key = pkDayKey(d)
  if (key === pkDayKey()) return formatPkTime(d)
  if (key === pkDayKey(new Date(Date.now() - 86400000))) return "Yesterday"
  return formatPkShortDate(d)
}

export function formatDaySeparator(date: Date) {
  const time = formatPkTime(date)
  const key = pkDayKey(date)
  if (key === pkDayKey()) return `Today ${time}`
  if (key === pkDayKey(new Date(Date.now() - 86400000))) return `Yesterday ${time}`
  return `${formatPkWeekdayDateTime(date).split(",")[0]} at ${time}`
}

export function shouldShowDaySeparator(current: string, previous?: string) {
  if (!previous) return true
  return pkDayKey(current) !== pkDayKey(previous)
}

export const ICEBREAKERS = [
  "Hi - thanks for matching. I’d love to learn more.",
  "Hey! Is this still open to chat about?",
  "Hello - happy to share more about my background.",
]
