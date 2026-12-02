import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { emptyResume } from "@/lib/resume/schema"
import { ResumePreview } from "@/components/resume/ResumePreview"

describe("ResumePreview header editor", () => {
  it("opens inline with social link fields and updates the header without scrolling", () => {
    const resume = emptyResume()
    resume.basics.name = "Ada Lovelace"
    const onPatchBasics = vi.fn()
    const onChangeProfile = vi.fn()

    render(
      <ResumePreview
        resume={resume}
        onPatchBasics={onPatchBasics}
        onChangeProfile={onChangeProfile}
      />
    )

    fireEvent.click(screen.getByRole("button", { name: "Edit resume header" }))
    const linkedin = screen.getByLabelText("LinkedIn")
    const github = screen.getByLabelText("GitHub")
    fireEvent.change(linkedin, { target: { value: "https://linkedin.com/in/ada" } })

    expect(github).toBeTruthy()
    expect(onChangeProfile).toHaveBeenCalledWith("LinkedIn", "https://linkedin.com/in/ada")
    expect(screen.getByLabelText("Full name")).toBeTruthy()
    expect(onPatchBasics).not.toHaveBeenCalled()
  })
})
