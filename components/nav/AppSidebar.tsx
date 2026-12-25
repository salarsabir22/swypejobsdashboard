"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { ChevronDown } from "lucide-react"
import { campusPathActive } from "@/lib/campus/nav"
import { withCampusFilters } from "@/lib/campus/range"
import { isNavPathActive } from "@/components/nav/NavGroupMenu"
import { NavUnreadBadge } from "@/components/nav/NavUnreadBadge"
import { useChatUnread } from "@/lib/hooks/use-chat-unread"
import { useAnnouncementUnread } from "@/lib/hooks/use-announcement-unread"
import { usePendingApprovals } from "@/lib/hooks/use-pending-approvals"
import type { SidebarItem, SidebarSection } from "@/components/nav/sidebar-sections"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

function linkActive(pathname: string, href: string, search: string, exact?: boolean) {
  if (href.startsWith("/campus")) return campusPathActive(pathname, href, search)
  if (exact) return pathname === href.split("#")[0].split("?")[0]
  return isNavPathActive(pathname, href)
}

function itemActive(pathname: string, search: string, item: SidebarItem) {
  if (item.children?.length) {
    return item.children.some((child) => linkActive(pathname, child.href, search, child.exact)) || linkActive(pathname, item.href, search, item.exact)
  }
  if (item.activePrefixes?.some((prefix) => isNavPathActive(pathname, prefix))) return true
  return linkActive(pathname, item.href, search, item.exact)
}

function NavLink({
  item,
  href,
  active,
  collapsed,
  chatUnread,
  announcementUnread,
  pendingApprovals,
  onNavigate,
  compact,
}: {
  item: SidebarItem
  href: string
  active: boolean
  collapsed: boolean
  compact?: boolean
  chatUnread: number
  announcementUnread: number
  pendingApprovals: number
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const badges: Record<string, number> = {
    "/chat": chatUnread,
    "/announcements": announcementUnread,
    "/campus/approvals": pendingApprovals,
  }
  const badgeCount = badges[item.href] || 0
  const link = (
    <Link
      href={href}
      title={item.label}
      onClick={onNavigate}
      aria-current={active && (item.flat || !item.children?.length) ? "page" : undefined}
      className={cn(
        "relative flex flex-1 items-center gap-3 rounded-[10px] px-2.5 font-medium text-sj-ink transition-colors hover:bg-sj-lav-2 hover:text-sj-violet-deep",
        compact ? "min-h-[34px] text-[0.8125rem] text-sj-ink-2 max-lg:min-h-11" : "min-h-9 text-sm max-lg:min-h-11",
        collapsed && "justify-center px-0",
        active && "bg-sj-lav font-semibold text-sj-violet-deep hover:bg-sj-lav"
      )}
    >
      {Icon ? (
        <span className="relative shrink-0">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <NavUnreadBadge count={badgeCount} />
        </span>
      ) : null}
      {collapsed ? (
        <span className="sr-only">{item.label}</span>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="truncate">{item.label}</span>
          {!Icon ? <NavUnreadBadge count={badgeCount} /> : null}
        </span>
      )}
    </Link>
  )

  if (!collapsed) return link

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  )
}

export function AppSidebar(props: {
  sections: SidebarSection[]
  collapsed?: boolean
  onNavigate?: () => void
  /** Footer links (Help, Settings): smaller rows. */
  compact?: boolean
}) {
  return (
    <Suspense fallback={<nav className="p-2" aria-label="Sidebar" />}>
      <AppSidebarNav {...props} />
    </Suspense>
  )
}

function AppSidebarNav({
  sections,
  collapsed = false,
  onNavigate,
  compact = false,
}: {
  sections: SidebarSection[]
  collapsed?: boolean
  onNavigate?: () => void
  compact?: boolean
}) {
  const pathname = usePathname()
  const params = useSearchParams()
  const search = params.toString()
  const chatUnread = useChatUnread()
  const announcementUnread = useAnnouncementUnread()
  const pendingApprovals = usePendingApprovals(
    sections.some((section) => section.items.some((item) => item.href === "/campus/approvals"))
  )
  const [open, setOpen] = useState<Record<string, boolean>>({})

  return (
    <nav className={cn("flex flex-col", compact ? "gap-0" : "gap-3")} aria-label={compact ? "More" : "Sidebar"}>
      {sections.map((section, index) => (
        <div key={`${section.label || "section"}-${index}`} className="flex flex-col gap-0.5">
          {section.label && !collapsed ? (
            <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-sj-muted">
              {section.label}
            </p>
          ) : null}
          {collapsed && index > 0 ? <div className="mx-2 my-1 h-px bg-border/80" aria-hidden /> : null}
          {section.items.map((item) => {
            const active = itemActive(pathname, search, item)
            const nested = !collapsed && !item.flat && item.children?.length ? item.children : null
            const expanded = open[item.href] ?? active
            const href = withCampusFilters(item.children?.length ? item.children[0].href : item.href, params)

            return (
              <div key={item.href}>
                <div className="flex items-center gap-0.5">
                  <NavLink
                    item={item}
                    href={href}
                    active={active}
                    collapsed={collapsed}
                    chatUnread={chatUnread}
                    announcementUnread={announcementUnread}
                    pendingApprovals={pendingApprovals}
                    onNavigate={onNavigate}
                    compact={compact}
                  />
                  {nested ? (
                    <button
                      type="button"
                      className="inline-flex h-9 w-8 shrink-0 max-lg:h-11 max-lg:w-11 items-center justify-center rounded-[10px] text-sj-muted hover:bg-sj-lav-2 hover:text-sj-violet-deep"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Collapse" : "Expand"} ${item.label}`}
                      onClick={() => setOpen((prev) => ({ ...prev, [item.href]: !expanded }))}
                    >
                      <ChevronDown className={cn("h-4 w-4 transition-transform", expanded && "rotate-180")} />
                    </button>
                  ) : null}
                </div>
                {nested && expanded ? (
                  <ul className="mb-1 ml-[21px] mt-0.5 space-y-0.5 border-l border-sj-line pl-2.5">
                    {nested.map((child) => {
                      const childActive = linkActive(pathname, child.href, search, child.exact)
                      return (
                        <li key={child.href}>
                          <Link
                            // Campus sub-pages are heavy server renders; prefetching all of them on every
                            // page load caused hundreds of requests (QA PERF-1). They load on click instead.
                            prefetch={false}
                            href={withCampusFilters(child.href, params)}
                            onClick={onNavigate}
                            aria-current={childActive ? "page" : undefined}
                            className={cn(
                              "flex min-h-8 items-center max-lg:min-h-11 rounded-lg px-2.5 text-[0.8125rem]",
                              childActive
                                ? "bg-sj-lav font-semibold text-sj-violet-deep"
                                : "font-medium text-sj-muted hover:bg-sj-lav-2 hover:text-sj-violet-deep"
                            )}
                          >
                            {child.label}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
              </div>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
