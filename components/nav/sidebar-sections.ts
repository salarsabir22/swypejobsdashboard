import {
  BarChart3,
  CircleHelp,
  Home,
  ListChecks,
  MessageSquare,
  Settings,
  UserRound,
  UsersRound,
  Bell,
  Briefcase,
  Building2,
  CreditCard,
  GitMerge,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Megaphone,
  Puzzle,
  Radio,
  Scale,
  School,
  Shield,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react"
import { canAccessModule } from "@/lib/admin/modules"
import { ADMIN_NAV_GROUPS } from "@/lib/admin/nav-groups"
import { campusNavForRole, type CampusNavItem } from "@/lib/campus/nav"
import type { UserRole } from "@/types"

export type SidebarLink = {
  href: string
  label: string
  icon?: LucideIcon
  exact?: boolean
}

export type SidebarItem = SidebarLink & {
  children?: SidebarLink[]
}

export type SidebarSection = {
  label?: string
  items: SidebarItem[]
  /** Rendered at the bottom of the sidebar (Help, Settings). */
  footer?: boolean
}

const ADMIN_ICONS: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard,
  "/admin/employers": Building2,
  "/admin/jobs": Briefcase,
  "/admin/safety": Shield,
  "/admin/users": Users,
  "/admin/universities": GraduationCap,
  "/admin/matching": GitMerge,
  "/admin/comms": Megaphone,
  "/admin/channels": Radio,
  "/admin/analytics": BarChart3,
  "/admin/team": UserCog,
  "/admin/billing": CreditCard,
  "/admin/alerts": Bell,
  "/admin/integrations": Puzzle,
  "/admin/compliance": Scale,
  "/campus": School,
}

function fromCampus(items: CampusNavItem[]): SidebarItem[] {
  return items.map((item) => ({
    href: item.href,
    label: item.label,
    icon: item.icon,
    children: item.children?.map((child) => ({ href: child.href, label: child.label, icon: child.icon })),
  }))
}

/** Job seeker and alumni sidebar (Dec 2026 redesign): six destinations, sub-pages nested under each. */
function studentSections(isAlumni: boolean): SidebarSection[] {
  const items: SidebarItem[] = [
    ...(isAlumni ? [{ href: "/dashboard", label: "Alumni home", icon: Home, exact: true }] : []),
    {
      href: "/discover",
      label: "Discover",
      icon: Layers,
      children: [
        { href: "/discover", label: "Swipe jobs" },
        { href: "/saved", label: "Saved jobs" },
        { href: "/feed", label: "Feed" },
      ],
    },
    { href: "/matches", label: "Applications", icon: ListChecks },
    { href: "/chat", label: "Messages", icon: MessageSquare },
    { href: "/community", label: "Community", icon: Users },
    {
      href: "/career-office",
      label: "Career center",
      icon: GraduationCap,
      children: [
        { href: "/career-office", label: "Overview" },
        { href: "/appointments", label: "Advising" },
        { href: "/announcements", label: "Notices" },
        { href: "/events", label: "Events" },
        { href: "/opportunities", label: "Study abroad" },
        { href: "/internships", label: "Internship credit" },
        { href: "/calendar", label: "My calendar" },
        ...(isAlumni ? [{ href: "/mentorship", label: "Mentorship" }] : []),
      ],
    },
    {
      href: "/profile",
      label: "Me",
      icon: UserRound,
      children: [
        { href: "/profile", label: "Profile", exact: true },
        { href: "/resume", label: "CV builder" },
        ...(isAlumni
          ? [{ href: "/profile/experience", label: "Employment history" }]
          : [{ href: "/dashboard", label: "My activity", exact: true }]),
      ],
    },
  ]
  return [
    { items },
    {
      footer: true,
      items: [
        { href: "/profile/details", label: "Settings", icon: Settings },
        { href: "/help", label: "Help and feedback", icon: CircleHelp },
      ],
    },
  ]
}

/** Employer sidebar (Dec 2026 redesign): four destinations; "+ Post a job" sits above it. */
function recruiterSections(): SidebarSection[] {
  return [
    {
      items: [
        {
          href: "/discover",
          label: "Candidates",
          icon: UsersRound,
          children: [
            { href: "/discover", label: "Applicants" },
            { href: "/find-people", label: "Find people" },
          ],
        },
        {
          href: "/jobs",
          label: "Jobs",
          icon: Briefcase,
          children: [
            { href: "/jobs", label: "All jobs", exact: true },
            { href: "/matches", label: "Pipeline" },
            { href: "/jobs#funnel", label: "Insights" },
          ],
        },
        {
          href: "/chat",
          label: "Messages",
          icon: MessageSquare,
          children: [
            { href: "/chat", label: "Chats" },
            { href: "/community", label: "Community" },
            { href: "/feed", label: "Feed" },
          ],
        },
        {
          href: "/company",
          label: "Company",
          icon: Building2,
          children: [
            { href: "/company", label: "Company profile" },
            { href: "/partnerships", label: "Campus partners" },
            { href: "/events", label: "Campus events" },
          ],
        },
      ],
    },
    {
      footer: true,
      items: [
        { href: "/help", label: "Help and feedback", icon: CircleHelp },
        { href: "/profile", label: "Settings", icon: Settings },
      ],
    },
  ]
}

export function sidebarSectionsFor(opts: {
  role: UserRole | "admin"
  isAlumni?: boolean
  staffRole?: string | null
  accessGrants?: string[] | null
  adminModules?: string[]
  pathname?: string
}): SidebarSection[] {
  const { role, isAlumni, staffRole, accessGrants, adminModules, pathname = "" } = opts
  const onCampus = pathname === "/campus" || pathname.startsWith("/campus/")

  if (role === "university") {
    const items = campusNavForRole(staffRole, accessGrants)
    return [
      { items: fromCampus(items.filter((item) => !item.footer)) },
      { footer: true, items: [{ href: "/help", label: "Help and feedback", icon: CircleHelp }, ...fromCampus(items.filter((item) => item.footer))] },
    ]
  }

  if (role === "admin") {
    if (onCampus) {
      return [
        { items: [{ href: "/admin", label: "Admin console", icon: Shield }] },
        { items: fromCampus(campusNavForRole("director")) },
      ]
    }
    const modules = adminModules?.length ? adminModules : ["all"]
    const sections: SidebarSection[] = ADMIN_NAV_GROUPS.map((group) => ({
      label: group.label,
      items: group.links
        .filter((link) => canAccessModule(modules, link.module))
        .map((link) => ({
          href: link.href,
          label: link.label,
          icon: ADMIN_ICONS[link.href],
          exact: link.exact,
        })),
    })).filter((section) => section.items.length)
    sections.push({ items: [{ href: "/campus", label: "Campus", icon: School }] })
    return sections
  }

  if (role === "recruiter") return recruiterSections()
  return studentSections(Boolean(isAlumni))
}

export function homeHrefFor(role: UserRole | "admin", isAlumni?: boolean) {
  if (role === "admin") return "/admin"
  if (role === "university") return "/campus"
  if (role === "recruiter") return "/discover"
  // Discover is the job seeker's first screen; alumni land on Alumni home.
  return isAlumni ? "/dashboard" : "/discover"
}

export function roleLabelFor(role: UserRole | "admin", isAlumni?: boolean, staffRole?: string | null) {
  if (role === "admin") return "Admin"
  if (role === "university") return staffRole || "Career office"
  if (role === "recruiter") return "Recruiter"
  return isAlumni ? "Alumni" : "Student"
}
