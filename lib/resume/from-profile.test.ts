import { describe, expect, it } from "vitest"
import { resumeContactBasics, resumeFromProfile, sameResumeContent } from "@/lib/resume/from-profile"
import { newResumeRecord, parseResumeLibrary, serializeResumeLibrary } from "@/lib/resume/schema"

const seed = {
  fullName: "Ada Lovelace",
  email: "ada@example.com",
  phone: "+1 555 0100",
  portfolioUrl: "https://ada.example.com/",
  university: "University of London",
  degree: "Mathematics",
  skills: ["Analysis"],
  linkedinUrl: "https://linkedin.com/in/ada",
  githubUrl: "https://github.com/ada",
}

describe("resume profile seeding", () => {
  it("keeps a blank resume to contact basics while profile resumes include profile sections", () => {
    const blank = resumeContactBasics(seed)
    const fromProfile = resumeFromProfile(seed)

    expect(blank.basics).toMatchObject({
      name: seed.fullName,
      email: seed.email,
      phone: seed.phone,
    })
    expect(blank.education).toHaveLength(0)
    expect(blank.skills).toHaveLength(0)
    expect(blank.basics.profiles).toHaveLength(0)
    expect(fromProfile.education[0]?.institution).toBe(seed.university)
    expect(fromProfile.skills.map((skill) => skill.name)).toEqual(seed.skills)
    expect(fromProfile.basics.profiles?.map((profile) => profile.network)).toEqual(["LinkedIn", "GitHub"])
  })

  it("recognizes profile versions with identical content despite generated row IDs", () => {
    expect(sameResumeContent(resumeFromProfile(seed), resumeFromProfile(seed))).toBe(true)
    expect(sameResumeContent(resumeFromProfile(seed), resumeContactBasics(seed))).toBe(false)

    const legacy = resumeFromProfile(seed)
    legacy.basics.profiles?.push({ network: "Portfolio", url: seed.portfolioUrl! })
    expect(sameResumeContent(legacy, resumeFromProfile(seed))).toBe(true)
  })

  it("preserves blank draft origin when resume documents are saved and loaded", () => {
    const blank = newResumeRecord(resumeContactBasics(seed), { title: "Untitled", source: "blank" })
    const loaded = parseResumeLibrary(serializeResumeLibrary([blank]))

    expect(loaded[0]?.source).toBe("blank")
    expect(loaded[0]?.resume.skills).toHaveLength(0)
    expect(loaded[0]?.resume.basics.name).toBe(seed.fullName)
  })
})
