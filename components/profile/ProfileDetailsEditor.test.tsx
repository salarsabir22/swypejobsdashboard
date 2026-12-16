import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ProfileDetailsEditor } from "./ProfileDetailsEditor"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

vi.mock("@/lib/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}))

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(),
}))

describe("ProfileDetailsEditor", () => {
  it("opens with existing details and the current completion percentage", () => {
    render(
      <ProfileDetailsEditor
        userId="student-1"
        initial={{
          bio: "Prefilled student bio",
          phone: "+92 300 1234567",
          personalEmail: "student@example.com",
          university: "University of Karachi",
          degree: "Computer Science",
          graduationYear: "2027",
          cgpa: "3.40",
          skills: ["TypeScript", "React"],
          tools: [],
          categories: ["Engineering"],
          linkedin: "https://linkedin.com/in/student",
          github: "",
          portfolio: "",
        }}
        completionPercent={67}
        completionHref="/profile#profile-photo"
        nextIncompleteLabel="Profile photo"
      />
    )

    expect(screen.getByDisplayValue("Prefilled student bio")).toBeTruthy()
    expect(screen.getByDisplayValue("+92 300 1234567")).toBeTruthy()
    expect(screen.getByDisplayValue("student@example.com")).toBeTruthy()

    const completionLink = screen.getByRole("link", { name: /Your profile is 67% complete/ })
    expect(completionLink.getAttribute("href")).toBe("/profile#profile-photo")
    expect(completionLink.textContent).toContain("Add Profile photo")
  })
})
