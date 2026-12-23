import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

const signUp = vi.fn()
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth: { signUp } }) }))

import SignupPage from "./page"

afterEach(() => {
  cleanup()
  window.history.replaceState(null, "", "/signup")
  signUp.mockReset()
})

describe("signup", () => {
  it("asks employers to choose Free or Pro before the form", () => {
    window.history.replaceState(null, "", "/signup?role=recruiter")
    render(<SignupPage />)
    expect(screen.getByText("Choose your plan first")).toBeTruthy()
    expect(screen.queryByLabelText(/Work email/)).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: /^Pro/ }))
    expect(screen.getByText(/then you'll go to checkout/)).toBeTruthy()
    expect(screen.getByLabelText(/Work email/)).toBeTruthy()
    expect(window.location.search).toContain("plan=pro")
  })

  it("blocks signup until the Terms and Privacy box is ticked", () => {
    render(<SignupPage />)
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Ayesha Khan" } })
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: "ayesha@example.com" } })
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "Str0ng!Passw0rd" } })
    fireEvent.click(screen.getByRole("button", { name: "Create my profile" }))
    expect(screen.getByText(/Please agree to the Terms of Service/)).toBeTruthy()
    expect(signUp).not.toHaveBeenCalled()

    const terms = screen.getByRole("checkbox", { name: /I agree to the Terms of Service and Privacy Policy/ })
    expect(screen.getByRole("link", { name: "Terms of Service" }).getAttribute("href")).toBe("/terms")
    expect(screen.getByRole("link", { name: "Privacy Policy" }).getAttribute("href")).toBe("/privacy")
    fireEvent.click(terms)
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: null })
    fireEvent.click(screen.getByRole("button", { name: "Create my profile" }))
    expect(signUp).toHaveBeenCalledTimes(1)
    const meta = signUp.mock.calls[0][0].options.data
    expect(meta.terms_accepted_at).toEqual(expect.any(String))
    expect(meta.terms_version).toEqual(expect.any(String))
  })

  it("blocks Google signup until the box is ticked", () => {
    render(<SignupPage />)
    fireEvent.click(screen.getByRole("button", { name: /Continue with Google/ }))
    expect(screen.getAllByText(/Please agree to the Terms of Service/).length).toBeGreaterThan(0)
  })
})
