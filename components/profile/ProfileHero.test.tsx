import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ProfileHero } from "./ProfileHero"

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  toast: vi.fn(),
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
  createSignedUrl: vi.fn(),
  update: vi.fn(),
  savedUpdates: [] as Record<string, string>[],
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}))

vi.mock("@/lib/hooks/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    storage: {
      from: () => ({
        upload: mocks.upload,
        getPublicUrl: mocks.getPublicUrl,
        createSignedUrl: mocks.createSignedUrl,
      }),
    },
    from: () => ({ update: mocks.update }),
  }),
}))

describe("ProfileHero media", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.savedUpdates.length = 0
    mocks.upload.mockResolvedValue({ error: null })
    mocks.getPublicUrl.mockImplementation((path: string) => ({
      data: { publicUrl: `https://storage.test/object/public/avatars/${path}` },
    }))
    mocks.createSignedUrl.mockImplementation(async (path: string) => ({
      data: { signedUrl: `https://storage.test/object/sign/avatars/${path}?token=valid` },
      error: null,
    }))
    mocks.update.mockImplementation((values: Record<string, string>) => {
      mocks.savedUpdates.push(values)
      const query = {
        eq: vi.fn(),
        select: vi.fn(),
        maybeSingle: vi.fn().mockResolvedValue({ data: { id: "student-1" }, error: null }),
      }
      query.eq.mockReturnValue(query)
      query.select.mockReturnValue(query)
      return query
    })
  })

  it("renders persisted avatar and cover and opens the full-size viewer", async () => {
    const { container } = render(
      <ProfileHero
        userId="student-1"
        name="Student"
        avatarUrl="https://storage.test/avatar.png"
        coverUrl="https://storage.test/cover.png"
      />
    )

    expect(container.querySelector('img[src="https://storage.test/cover.png"]')).not.toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "View profile photo" }))
    const avatarDialog = await screen.findByRole("dialog")
    expect(avatarDialog.querySelector('img[alt="Profile photo"]')?.getAttribute("src")).toBe("https://storage.test/avatar.png")
    fireEvent.keyDown(document, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    fireEvent.click(screen.getByRole("button", { name: "View cover photo" }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.querySelector('img[alt="Cover photo"]')?.getAttribute("src")).toBe("https://storage.test/cover.png")

    fireEvent.keyDown(document, { key: "Escape" })
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  })

  it("persists uploaded avatar and cover URLs using the fields the profile reads", async () => {
    const { container } = render(<ProfileHero userId="student-1" name="Student" editable />)
    const inputs = container.querySelectorAll('input[type="file"]')
    const coverFile = new File(["cover"], "cover.png", { type: "image/png" })
    const avatarFile = new File(["avatar"], "avatar.png", { type: "image/png" })

    fireEvent.change(inputs[0], { target: { files: [coverFile] } })
    await waitFor(() => expect(mocks.savedUpdates).toContainEqual({
      cover_url: "https://storage.test/object/public/avatars/student-1/cover",
    }))

    fireEvent.change(inputs[1], { target: { files: [avatarFile] } })
    await waitFor(() => expect(mocks.savedUpdates).toContainEqual({
      avatar_url: "https://storage.test/object/public/avatars/student-1/avatar",
    }))

    expect(Array.from(container.querySelectorAll("img")).some((image) =>
      image.getAttribute("src")?.includes("/object/sign/avatars/student-1/cover")
    )).toBe(true)
    fireEvent.click(screen.getByRole("button", { name: "View profile photo" }))
    const dialog = await screen.findByRole("dialog")
    expect(dialog.querySelector('img[alt="Profile photo"]')?.getAttribute("src"))
      .toContain("/object/sign/avatars/student-1/avatar")
    expect(mocks.refresh).toHaveBeenCalled()
  })
})
