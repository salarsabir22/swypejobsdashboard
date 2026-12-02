import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { MultiSelectControl, type DiscoverFilterField } from "./DiscoverFilters"

describe("discover multi-select All option", () => {
  it("reports a partial selection and clears it when All is selected", () => {
    const onChange = vi.fn()
    const field: Extract<DiscoverFilterField, { kind: "multi" }> = {
      id: "type",
      label: "Type",
      kind: "multi",
      value: ["internship"],
      options: [
        { value: "internship", label: "Internship" },
        { value: "full_time", label: "Full-time" },
      ],
      onChange,
    }

    const { rerender } = render(<MultiSelectControl field={field} />)
    fireEvent.click(screen.getByRole("button", { name: "Type" }))
    const allOption = screen.getByRole("checkbox", { name: "All" })

    expect(allOption.getAttribute("aria-checked")).toBe("mixed")
    fireEvent.click(allOption)
    expect(onChange).toHaveBeenCalledWith([])

    rerender(<MultiSelectControl field={{ ...field, value: [] }} />)
    expect(screen.getByRole("checkbox", { name: "All" }).getAttribute("aria-checked")).toBe("true")
  })
})
