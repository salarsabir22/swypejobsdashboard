import { createClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { publicStorageUrl } from "@/lib/storage/signed-url"

describe("publicStorageUrl", () => {
  const supabase = createClient("https://project.supabase.co", "test-anon-key")

  it("normalizes stored paths and signed URLs to stable public URLs", () => {
    const path = "student-1/avatar-image-id"
    const expected = `https://project.supabase.co/storage/v1/object/public/avatars/${path}`

    expect(publicStorageUrl(supabase, "avatars", path)).toBe(expected)
    expect(publicStorageUrl(
      supabase,
      "avatars",
      `https://project.supabase.co/storage/v1/object/sign/avatars/${path}?token=expired`
    )).toBe(expected)
  })

  it("leaves external URLs unchanged and handles empty values", () => {
    expect(publicStorageUrl(supabase, "avatars", "https://cdn.example.com/avatar.png"))
      .toBe("https://cdn.example.com/avatar.png")
    expect(publicStorageUrl(supabase, "avatars", null)).toBeNull()
  })
})
