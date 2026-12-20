"use client"

import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const lockMobile = pathname === "/discover"

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0 max-w-[1728px] px-4 sm:px-6 lg:px-10",
        lockMobile
          ? "flex h-[calc(100dvh-var(--app-header-height))] flex-col overflow-hidden overscroll-none py-2 pb-[var(--app-tabbar-offset)] lg:h-auto lg:min-h-[calc(100dvh-var(--app-header-height))] lg:overflow-visible lg:overscroll-auto lg:py-7 lg:pb-7"
          : "min-h-[calc(100dvh-var(--app-header-height))] py-4 max-lg:pb-[calc(1rem+var(--app-tabbar-offset))] sm:py-5 lg:py-7"
      )}
    >
      {children}
    </div>
  )
}
