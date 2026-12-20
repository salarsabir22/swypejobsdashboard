import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { StudentJobActions } from "./StudentJobActions"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  toast: vi.fn(),
  insert: vi.fn(),
  remove: vi.fn(),
  direction: null as string | null,
}))

vi.mock("next/navigation", () => {
  const router = { push: mocks.push }
  return { useRouter: () => router }
})
vi.mock("@/lib/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }))
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        delete: () => {
          mocks.remove()
          return query
        },
        insert: mocks.insert,
        maybeSingle: async () => ({ data: mocks.direction ? { direction: mocks.direction } : null }),
      }
      return query
    },
  }),
}))

const props = { userId: "s1", jobId: "j1", jobTitle: "Intern", companyName: "Sample Foods" }

describe("StudentJobActions", () => {
  beforeEach(() => {
    cleanup()
    vi.clearAllMocks()
    mocks.direction = null
    mocks.insert.mockResolvedValue({ error: null })
  })

  it("applies once and says so", async () => {
    render(<StudentJobActions {...props} />)
    expect(await screen.findByText(/sends your profile and CV to Sample Foods/)).toBeTruthy()
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(await screen.findByText("You applied")).toBeTruthy()
    expect(mocks.insert).toHaveBeenCalledWith({ student_id: "s1", job_id: "j1", direction: "right" })
  })

  it("applies straight from a saved role", async () => {
    mocks.direction = "saved"
    render(<StudentJobActions {...props} />)
    fireEvent.click(await screen.findByRole("button", { name: "Apply" }))
    expect(await screen.findByText("You applied")).toBeTruthy()
    expect(mocks.remove).toHaveBeenCalledTimes(1)
  })

  it("keeps the save when the role needs the apply form", async () => {
    mocks.direction = "saved"
    render(<StudentJobActions {...props} profileIncomplete />)
    fireEvent.click(await screen.findByRole("button", { name: "Apply" }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalled())
    expect(mocks.remove).not.toHaveBeenCalled()
    expect(mocks.insert).not.toHaveBeenCalled()
  })

  it("offers no Apply once the deadline has passed", async () => {
    mocks.direction = "left"
    render(<StudentJobActions {...props} closed />)
    expect(await screen.findByText(/have closed/)).toBeTruthy()
    expect(screen.queryByRole("button")).toBeNull()
  })
})
