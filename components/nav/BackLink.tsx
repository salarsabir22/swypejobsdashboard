"use client"

import { useSyncExternalStore } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import { previousPage } from "./nav-history"

const noSubscription = () => () => {}

/**
 * "← Back" that returns to the page the user came from (DEV-45, DEV-47). Opened from a shared
 * link or a new tab, there is no previous page, so it goes to `fallbackHref` with `fallbackLabel`.
 */
export function BackLink({
  fallbackHref,
  fallbackLabel,
  className,
}: {
  fallbackHref: string
  fallbackLabel: string
  className?: string
}) {
  const router = useRouter()
  // Read after hydration only; the server render always shows the fixed page.
  const hasPrevious = useSyncExternalStore(
    noSubscription,
    () => previousPage() !== null,
    () => false
  )

  return (
    <Link
      href={fallbackHref}
      onClick={(event) => {
        if (!hasPrevious || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        router.back()
      }}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-sj-muted hover:text-sj-ink sm:min-h-0",
        className
      )}
    >
      <ArrowLeft className="size-4" aria-hidden />
      {hasPrevious ? "Back" : fallbackLabel}
    </Link>
  )
}
