"use client"

import type { FocusEventHandler } from "react"
import { SearchablePicker } from "@/components/ui/searchable-picker"
import { PAKISTANI_UNIVERSITIES, UNIVERSITY_OTHER } from "@/lib/pakistan-universities"

export function UniversityPicker({
  value,
  onChange,
  id,
  ariaRequired,
  ariaInvalid,
  ariaDescribedBy,
  onBlur,
}: {
  value: string
  onChange: (value: string) => void
  id?: string
  ariaRequired?: boolean
  ariaInvalid?: boolean
  ariaDescribedBy?: string
  onBlur?: FocusEventHandler<HTMLInputElement>
}) {
  return (
    <SearchablePicker
      options={PAKISTANI_UNIVERSITIES}
      value={value}
      onChange={onChange}
      placeholder="Search any university in Pakistan"
      otherLabel={UNIVERSITY_OTHER}
      id={id}
      ariaRequired={ariaRequired}
      ariaInvalid={ariaInvalid}
      ariaDescribedBy={ariaDescribedBy}
      onBlur={onBlur}
    />
  )
}
