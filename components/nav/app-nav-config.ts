import { Briefcase, Building2, Columns3, Home, Layers, ListChecks, MessageSquare, UserRound, UsersRound, type LucideIcon } from "lucide-react"

export type TabItem = { href: string; label: string; icon: LucideIcon }

/** Mobile bottom tabs. Home first (matches the sidebar); Community and Career center live in the menu. */
export const studentTabs: TabItem[] = [
  { href: "/dashboard", icon: Home, label: "Home" },
  { href: "/discover", icon: Layers, label: "Discover" },
  { href: "/matches", icon: ListChecks, label: "Applications" },
  { href: "/chat", icon: MessageSquare, label: "Messages" },
  { href: "/profile", icon: UserRound, label: "Me" },
]

export const recruiterTabs: TabItem[] = [
  { href: "/discover", icon: UsersRound, label: "Candidates" },
  { href: "/jobs", icon: Briefcase, label: "Jobs" },
  { href: "/matches", icon: Columns3, label: "Pipeline" },
  { href: "/chat", icon: MessageSquare, label: "Messages" },
  { href: "/company", icon: Building2, label: "Company" },
]
