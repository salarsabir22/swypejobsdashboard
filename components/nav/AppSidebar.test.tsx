import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { AppSidebar } from "@/components/nav/AppSidebar"
import { sidebarSectionsFor } from "@/components/nav/sidebar-sections"

const nav = vi.hoisted(() => ({ pathname: "/campus" }))
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock("@/lib/hooks/use-chat-unread", () => ({ useChatUnread: () => 0 }))
vi.mock("@/lib/hooks/use-announcement-unread", () => ({ useAnnouncementUnread: () => 0 }))
vi.mock("@/lib/hooks/use-pending-approvals", () => ({ usePendingApprovals: () => 0 }))

afterEach(cleanup)

describe("sidebar", () => {
  it("shows the career-office menu without dropdowns (DEV-2)", () => {
    nav.pathname = "/campus/pending"
    render(<AppSidebar sections={sidebarSectionsFor({ role: "university", staffRole: "director" })} />)
    expect(screen.queryAllByRole("button")).toHaveLength(0)
    expect(screen.queryByText("Pending items")).toBeNull()
    // A sub-page still highlights the entry it belongs to.
    expect(screen.getByRole("link", { name: "Review" }).getAttribute("aria-current")).toBe("page")
    expect(screen.getByRole("link", { name: "Today" }).getAttribute("aria-current")).toBeNull()
  })
  it("keeps the dropdowns for students", () => {
    nav.pathname = "/discover"
    render(<AppSidebar sections={sidebarSectionsFor({ role: "student" })} />)
    expect(screen.getByRole("button", { name: "Collapse Discover" })).toBeTruthy()
    expect(screen.getByText("Saved jobs")).toBeTruthy()
  })
})
