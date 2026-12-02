import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import LoginPage from "./page"

describe("login password field", () => {
  it("shows no dot placeholder and only reveals the password through the eye toggle", () => {
    render(<LoginPage />)

    const password = screen.getByLabelText(/Password/)
    expect(password.getAttribute("placeholder")).toBeNull()
    expect(password.getAttribute("type")).toBe("password")

    fireEvent.focus(password)
    expect(password.getAttribute("type")).toBe("password")

    fireEvent.change(password, { target: { value: "actual-password" } })
    expect((password as HTMLInputElement).value).toBe("actual-password")

    fireEvent.click(screen.getByRole("button", { name: "Show password" }))
    expect(password.getAttribute("type")).toBe("text")
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }))

    
    expect(password.getAttribute("type")).toBe("password")
  })
})
