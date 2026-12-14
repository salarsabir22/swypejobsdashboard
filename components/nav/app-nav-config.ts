import { Briefcase, Building2, Columns3, Layers, ListChecks, MessageSquare, UserRound, Users, UsersRound, type LucideIcon } from "lucide-react"

export type TabItem = { href: string; label: string; icon: LucideIcon }

/** Mobile bottom tabs (Dec 2026 redesign). Career center opens from Me. */
export const studentTabs: TabItem[] = [
  { href: "/discover", icon: Layers, label: "Discover" },
  { href: "/matches", icon: ListChecks, label: "Applications" },
  { href: "/chat", icon: MessageSquare, label: "Messages" },
  { href: "/community", icon: Users, label: "Community" },
  { href: "/profile", icon: UserRound, label: "Me" },
]

export const recruiterTabs: TabItem[] = [
  { href: "/discover", icon: UsersRound, label: "Candidates" },
  { href: "/jobs", icon: Briefcase, label: "Jobs" },
  { href: "/matches", icon: Columns3, label: "Pipeline" },
  { href: "/chat", icon: MessageSquare, label: "Messages" },
  { href: "/company", icon: Building2, label: "Company" },
]
