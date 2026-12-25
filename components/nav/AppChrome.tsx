"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronsUpDown, LogOut, Menu, MessageSquareText, Moon, Plus, Settings, Sun, UserRound } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { Logo } from "@/components/brand/Logo"
import { CampusSearch } from "@/components/campus/CampusSearch"
import { AppSidebar } from "@/components/nav/AppSidebar"
import { AppBottomNav } from "@/components/nav/AppBottomNav"
import { AppMain } from "@/components/nav/AppMain"
import { NotificationBell } from "@/components/nav/NotificationBell"
import { ShareProfileMenuItem } from "@/components/share/ShareButton"
import { homeHrefFor, roleLabelFor, sidebarSectionsFor, type SidebarSection } from "@/components/nav/sidebar-sections"
import { profileSharePath } from "@/lib/share/profile-path"
import { campusStaffCanSearch } from "@/lib/campus/staff-roles"
import { formatIobmStaffRole } from "@/lib/sso/iobm"
import type { AppShellUser } from "@/lib/nav/app-shell-user"
import { useTheme } from "@/lib/hooks/use-theme"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

/** A small tinted tile with two letters, used for the company and campus cards. */
function OrgCard({ initials, title, subtitle }: { initials: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-sj-line bg-white p-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sj-lav text-[0.8125rem] font-bold text-sj-violet-deep">
        {initials}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-sj-ink">{title}</span>
        <span className="block truncate text-xs text-sj-muted">{subtitle}</span>
      </span>
    </div>
  )
}

export function AppChrome({ user, children }: { user: AppShellUser; children: React.ReactNode }) {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const { theme, setTheme } = useTheme()

  const displayName = user.fullName ?? user.email?.split("@")[0] ?? "User"
  const initials = initialsOf(displayName)
  const homeHref = homeHrefFor(user.role, user.isAlumni)
  const roleLabel = user.role === "university" ? formatIobmStaffRole(user.staffRole) : roleLabelFor(user.role, user.isAlumni)
  const sharePath = user.userId && user.role !== "admin" && user.role !== "university" ? profileSharePath(user.role, user.userId) : null
  const shareTitle = user.shareTitle || user.fullName || (user.role === "recruiter" ? "Company profile" : "Profile")
  const onCampus = pathname === "/campus" || pathname.startsWith("/campus/")
  const showSearch =
    (user.role === "university" && campusStaffCanSearch(user.staffRole)) || (user.role === "admin" && onCampus)

  const sections = useMemo(
    () =>
      sidebarSectionsFor({
        role: user.role,
        isAlumni: user.isAlumni,
        staffRole: user.staffRole,
        accessGrants: user.accessGrants,
        adminModules: user.adminModules,
        pathname,
      }),
    [user.role, user.isAlumni, user.staffRole, user.accessGrants, user.adminModules, pathname]
  )
  const mainSections = useMemo(() => sections.filter((s: SidebarSection) => !s.footer), [sections])
  const footerSections = useMemo(() => sections.filter((s: SidebarSection) => s.footer), [sections])

  // Each page gets its own tab title from the sidebar entry it sits under, e.g. "Discover · SwypeJobs".
  useEffect(() => {
    let best: { href: string; label: string } | null = null
    for (const section of sections) {
      for (const item of section.items) {
        for (const entry of [item, ...(item.children || [])]) {
          const path = entry.href.split(/[?#]/)[0]
          const hit = pathname === path || (path !== "/" && pathname.startsWith(`${path}/`))
          if (hit && (!best || path.length > best.href.length)) best = { href: path, label: entry.label }
        }
      }
    }
    // Pages outside the sidebar keep the title from their own metadata.
    if (!best) return
    const wanted = `${best.label} · SwypeJobs`
    document.title = wanted
    // A save, filter change or router.refresh() re-applies the layout's default title while the
    // path stays the same, so this effect doesn't re-run: put the page title back when that happens.
    const observer = new MutationObserver(() => {
      if (document.title === "SwypeJobs Dashboard" && wanted !== document.title) document.title = wanted
    })
    observer.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => observer.disconnect()
  }, [sections, pathname])

  const signOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    window.location.href = "/login"
  }

  const orgCard =
    user.role === "recruiter" ? (
      <OrgCard initials={initialsOf(user.shareTitle || "Company")} title={user.shareTitle || "Your company"} subtitle="Company account" />
    ) : user.role === "university" ? (
      <OrgCard
        initials={initialsOf(user.university || "Campus")}
        title="Career Development Center"
        subtitle={user.university || "Your campus"}
      />
    ) : null

  const strength = user.role === "student" && !user.isAlumni ? user.profileStrength : null
  const strengthCard =
    strength && strength.percent < 100 ? (
      <Link
        href={strength.next?.href || "/profile"}
        onClick={() => setMenuOpen(false)}
        className="block rounded-xl border border-sj-line bg-white p-3 transition-colors hover:border-sj-lav-line hover:bg-sj-lav-2"
      >
        <span className="block text-[0.8125rem] font-semibold text-sj-ink">Profile {strength.percent}% complete</span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-sj-line">
          <span className="block h-full rounded-full bg-sj-violet" style={{ width: `${strength.percent}%` }} />
        </span>
        {strength.next ? (
          <span className="mt-2 block truncate text-xs text-sj-muted">Next: {strength.next.label}</span>
        ) : null}
      </Link>
    ) : null

  const navBody = (onNavigate?: () => void) => (
    <>
      {orgCard || user.role === "recruiter" ? (
        <div className="space-y-3 px-3 pb-2">
          {orgCard}
          {user.role === "recruiter" ? (
            <Button asChild className="h-10 w-full rounded-full max-lg:h-11">
              <Link href="/jobs/new" onClick={onNavigate}>
                <Plus className="h-4 w-4" />
                Post a job
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      {showSearch ? (
        <div className="px-3 pb-1 pt-1">
          <CampusSearch />
        </div>
      ) : null}
      <AppSidebar sections={mainSections} onNavigate={onNavigate} />
    </>
  )

  const footer = (onNavigate?: () => void) => (
    <div className="space-y-2 border-t border-sj-line px-1 pb-3 pt-2">
      {footerSections.length ? <AppSidebar sections={footerSections} compact onNavigate={onNavigate} /> : null}
      {strengthCard ? <div className="px-3">{strengthCard}</div> : null}
      <div className="px-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-sj-lav-2"
              aria-label="Account menu"
            >
              <Avatar className="h-8 w-8">
                <AvatarImage src={user.avatarUrl ?? undefined} alt="" />
                <AvatarFallback className="bg-sj-ink text-[11px] font-semibold text-white">{initials}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-sj-ink">{displayName}</span>
                <span className="block truncate text-xs text-sj-muted">{roleLabel}</span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-sj-muted" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56 rounded-xl p-1.5">
            <DropdownMenuLabel className="font-normal">
              <p className="truncate text-sm font-medium">{displayName}</p>
              <p className="mt-1 truncate text-xs text-muted-foreground">{user.email ?? roleLabel}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {user.role !== "admin" && user.role !== "university" ? (
              <>
                <DropdownMenuItem asChild>
                  <Link href={user.role === "recruiter" ? "/company" : "/profile"} onClick={onNavigate}>
                    <UserRound />
                    {user.role === "recruiter" ? "Company profile" : "Profile"}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={user.role === "recruiter" ? "/account" : "/profile/details#account"} onClick={onNavigate}>
                    <Settings />
                    Account settings
                  </Link>
                </DropdownMenuItem>
                {sharePath ? <ShareProfileMenuItem path={sharePath} title={shareTitle} /> : null}
                <DropdownMenuItem asChild>
                  <Link href="/feedback" onClick={onNavigate}>
                    <MessageSquareText />
                    Feedback
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : (
              <>
                {/* Career office and admin accounts had only Sign out: no way to edit their own name. */}
                <DropdownMenuItem asChild>
                  <Link href="/account" onClick={onNavigate}>
                    <UserRound />
                    My account
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem onSelect={() => setTheme(theme === "dark" ? "light" : "dark")}>
              {theme === "dark" ? <Sun /> : <Moon />}
              {theme === "dark" ? "Light mode" : "Dark mode"}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )

  return (
    <div
      className={cn(
        "min-h-screen overflow-x-hidden text-foreground selection:bg-sj-lav [--app-header-height:3rem] [--app-sidebar-width:0px] lg:[--app-header-height:0px] lg:[--app-sidebar-width:216px]",
        // DEV-2: the career-office portal sits on cream so its white cards stand out.
        user.role === "university" || onCampus ? "bg-sj-cream" : "bg-sj-page"
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-sj-ink focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[216px] flex-col border-r border-sj-line bg-white lg:flex">
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <Link href={homeHref} aria-label="SwypeJobs home" className="flex h-11 items-center rounded-md">
            <Logo size={20} />
          </Link>
          <NotificationBell />
        </div>
        <div className="flex-1 overflow-y-auto pb-3">{navBody()}</div>
        {footer()}
      </aside>

      <header className="fixed inset-x-0 top-0 z-50 h-12 border-b border-sj-line bg-white/90 backdrop-blur-xl lg:hidden">
        <div className="flex h-full items-center gap-1 px-2">
          <Drawer direction="left" handleOnly open={menuOpen} onOpenChange={setMenuOpen}>
            <DrawerTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </DrawerTrigger>
            <DrawerContent className="flex h-full max-h-dvh flex-col bg-white">
              <DrawerHeader className="px-5 pb-2 text-left">
                <DrawerTitle>
                  <Logo size={22} />
                </DrawerTitle>
                <DrawerDescription className="sr-only">
                  {displayName} · {roleLabel}
                </DrawerDescription>
              </DrawerHeader>
              <div className="flex-1 overflow-y-auto pb-3">{navBody(() => setMenuOpen(false))}</div>
              {footer(() => setMenuOpen(false))}
            </DrawerContent>
          </Drawer>

          <Link href={homeHref} aria-label="SwypeJobs home" className="flex h-11 min-w-0 flex-1 items-center rounded-md px-1">
            <Logo size={20} />
          </Link>
          <NotificationBell />
        </div>
      </header>

      <main
        id="main-content"
        className={cn("min-w-0 pt-[var(--app-header-height)] lg:pl-[var(--app-sidebar-width)]")}
      >
        <AppMain>{children}</AppMain>
      </main>
      <AppBottomNav role={user.role} />
    </div>
  )
}
