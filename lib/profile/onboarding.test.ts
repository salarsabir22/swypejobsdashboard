import { describe, expect, it } from "vitest"
import { onboardingProfileUpdate } from "./onboarding"

describe("onboardingProfileUpdate", () => {
  it("writes the media and bio fields consumed by the student profile", () => {
    expect(onboardingProfileUpdate({
      bio: "Student bio",
      avatarUrl: "avatar-storage-url",
      coverUrl: "cover-storage-url",
    })).toEqual({
      bio: "Student bio",
      avatar_url: "avatar-storage-url",
      cover_url: "cover-storage-url",
    })
  })

  it("does not clear existing media when no replacement was selected", () => {
    expect(onboardingProfileUpdate({ bio: "Updated bio" })).toEqual({ bio: "Updated bio" })
  })
})
