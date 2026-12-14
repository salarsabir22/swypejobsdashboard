import {
  Calendar,
  ClipboardCheck,
  BarChart3,
  LayoutDashboard,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react"
import { campusCapsFor } from "@/lib/campus/staff-permissions"

type CampusCapability =
  | "view_home"
  | "view_advising"
  | "view_events"
  | "view_reports"
  | "view_equity"
  | "view_actions"
  | "view_international"
  | "view_sso"
  | "export"
  | "mutate"

export type CampusNavLink = { href: string; label: string; capability: CampusCapability; icon?: LucideIcon }

export type CampusNavItem = CampusNavLink & {
  children?: CampusNavLink[]
  /** Shown at the bottom of the sidebar (Settings). */
  footer?: boolean
}

export const CAMPUS_NAV: CampusNavItem[] = [
  // Dec 2026 redesign: five destinations (Today, Review, People, Campus, Reports) plus Settings.
  // Each page's sub-pages show as children here and as a row of links under the page title.
  { href: "/campus", label: "Today", icon: LayoutDashboard, capability: "view_home" },
  {
    href: "/campus/approvals",
    label: "Review",
    icon: ClipboardCheck,
    capability: "view_actions",
    children: [
      { href: "/campus/approvals", label: "Approvals", capability: "view_actions" },
      { href: "/campus/pending", label: "Pending items", capability: "view_actions" },
      { href: "/campus/jobs", label: "Jobs and applications", capability: "view_actions" },
      { href: "/campus/collections", label: "Curated jobs", capability: "view_actions" },
    ],
  },
  {
    href: "/campus/people",
    label: "People",
    icon: Users,
    capability: "view_actions",
    children: [
      { href: "/campus/people?kind=students", label: "Students", capability: "view_actions" },
      { href: "/campus/people?kind=alumni", label: "Alumni", capability: "view_actions" },
      { href: "/campus/people/groups", label: "Groups", capability: "view_actions" },
      { href: "/campus/employers", label: "Employers", capability: "view_actions" },
    ],
  },
  {
    href: "/campus/events",
    label: "Campus",
    icon: Calendar,
    capability: "view_events",
    children: [
      { href: "/campus/events", label: "Events and fairs", capability: "view_events" },
      { href: "/campus/calendar", label: "Calendar", capability: "view_home" },
      { href: "/campus/services", label: "Advising", capability: "view_advising" },
      { href: "/campus/opportunities", label: "Study abroad", capability: "view_international" },
      { href: "/campus/announcements", label: "Notices", capability: "view_actions" },
      { href: "/campus/communication", label: "Messages", capability: "view_actions" },
    ],
  },
  {
    href: "/campus/reports",
    label: "Reports",
    icon: BarChart3,
    capability: "view_reports",
    children: [
      { href: "/campus/reports", label: "Overview", capability: "view_reports" },
      { href: "/campus/outcomes", label: "Outcomes", capability: "view_reports" },
      { href: "/campus/applications", label: "Applications", capability: "view_reports" },
      { href: "/campus/market", label: "Employers and jobs", capability: "view_reports" },
      { href: "/campus/engagement", label: "Engagement", capability: "view_reports" },
      { href: "/campus/departments", label: "Departments", capability: "view_reports" },
      { href: "/campus/trends", label: "Trends", capability: "view_reports" },
      { href: "/campus/equity", label: "Fair access", capability: "view_equity" },
    ],
  },
  {
    href: "/campus/settings",
    label: "Settings",
    icon: Settings,
    capability: "view_sso",
    footer: true,
    children: [
      { href: "/campus/users", label: "Team and access", capability: "view_actions" },
      { href: "/campus/actions", label: "Activity log", capability: "view_actions" },
      { href: "/campus/settings", label: "Integrations", capability: "view_sso" },
    ],
  },
]

export type CampusNavGroup = { label: string; items: CampusNavLink[] }

function allowed(caps: Set<CampusCapability>, capability: CampusCapability) {
  return caps.has(capability)
}

export function campusNavForRole(staffRole?: string | null, grants?: string[] | null): CampusNavItem[] {
  const caps = campusCapsFor(staffRole, grants)
  return CAMPUS_NAV.flatMap((item) => {
    const children = (item.children || []).filter((child) => allowed(caps, child.capability))
    if (!allowed(caps, item.capability) && !children.length) return []
    return [{ ...item, children: children.length ? children : undefined }]
  })
}

/** Flat groups for legacy dropdowns (platform admin on /campus). */
export function campusNavGroups(staffRole?: string | null, grants?: string[] | null): CampusNavGroup[] {
  const items = campusNavForRole(staffRole, grants)
  const primary = items
    .filter((item) => !item.children)
    .map((item) => ({ href: item.href, label: item.label, capability: item.capability }))
  const nested = items.filter((item) => item.children?.length)
  const groups: CampusNavGroup[] = [{ label: "CDC", items: primary }]
  for (const item of nested) {
    groups.push({
      label: item.label,
      items: (item.children || []).map(({ href, label, capability }) => ({ href, label, capability })),
    })
  }
  return groups.filter((group) => group.items.length)
}

const CAMPUS_FLAT: CampusNavLink[] = CAMPUS_NAV.flatMap((item) => [item, ...(item.children || [])]).filter(
  (link, index, all) => all.findIndex((other) => other.href === link.href) === index
)

export const CAMPUS_WORK: CampusNavLink[] = CAMPUS_FLAT.filter((item) =>
  ["/campus", "/campus/approvals", "/campus/collections", "/campus/employers", "/campus/services"].includes(item.href)
).map(({ href, label, capability }) => ({ href, label, capability }))

export const CAMPUS_MORE: CampusNavLink[] = CAMPUS_FLAT.filter((item) =>
  ["/campus/announcements", "/campus/events", "/campus/opportunities", "/campus/actions", "/campus/settings"].includes(
    item.href
  )
).map(({ href, label, capability }) => ({ href, label, capability }))

export const CAMPUS_REPORTS: CampusNavLink[] =
  CAMPUS_NAV.find((item) => item.href === "/campus/reports")?.children?.map(({ href, label, capability }) => ({
    href,
    label,
    capability,
  })) || []

export function campusPathActive(pathname: string, href: string, search = "") {
  const [path, query] = href.split("?")
  if (path === "/campus") return pathname === "/campus"
  if (query) {
    const kind = new URLSearchParams(query).get("kind")
    const current = new URLSearchParams(search).get("kind") || "students"
    return pathname === path && (!kind || current === kind)
  }
  return pathname === path || pathname.startsWith(`${path}/`)
}
