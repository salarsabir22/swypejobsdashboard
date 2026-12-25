import { beforeEach, describe, expect, it, vi } from "vitest"
import { resolveStaff } from "@/lib/admin/staff-role"
import { scimActiveFromPatch, scimBoolean } from "@/lib/sso/scim-active"
import { safeInternalPath } from "@/lib/utils"
import { isSameSitePath } from "@/lib/hiring/google-connect"
import { toPdf } from "@/lib/export/formats"

const mocks = vi.hoisted(() => ({ admin: vi.fn(), campus: vi.fn(), audit: vi.fn() }))
vi.mock("@/lib/admin/api-auth", () => ({ requireAdminApi: mocks.admin, writeAudit: mocks.audit }))
vi.mock("@/lib/campus/staff-api", () => ({ requireCampusCapabilityApi: mocks.campus }))
vi.mock("@/lib/campus/access", () => ({ writeCampusAudit: mocks.audit }))
vi.mock("@/lib/campus/directory", () => ({ directoryUniversity: (name: string) => name }))

const post = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) })

beforeEach(() => vi.clearAllMocks())

describe("admin role", () => {
  it("refuses access when the role can't be read", () => {
    expect(resolveStaff({ data: null, error: { code: "57014", message: "timeout" } })).toBeNull()
    expect(resolveStaff({ data: null, error: { message: "fetch failed" } })).toBeNull()
  })
  it("still lets the first admin in when the table doesn't exist", () => {
    expect(resolveStaff({ data: null, error: { code: "PGRST205" } })?.staffRole).toBe("super_admin")
  })
  it("gives an admin without a row the least privilege", () => {
    const staff = resolveStaff({ data: null, error: null })
    expect(staff?.staffRole).toBe("moderator")
    expect(staff?.modules).not.toContain("all")
  })
})

describe("admin team API", () => {
  it.each([
    { action: "set_role", userId: "me", staffRole: "moderator", modules: ["all"] },
    { action: "invite", email: "me@example.com", staffRole: "moderator", modules: ["all"] },
  ])("stops a moderator from handing out permissions: $action", async (body) => {
    const from = vi.fn()
    mocks.admin.mockResolvedValue({ user: { id: "me", email: "me@example.com" }, staffRole: "moderator", modules: ["team"], admin: { from } })
    const { POST } = await import("@/app/api/admin/team/route")
    expect((await POST(post(body))).status).toBe(403)
    expect(from).not.toHaveBeenCalled()
  })
  it("lets a super admin change a role", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }))
    mocks.admin.mockResolvedValue({ user: { id: "boss" }, staffRole: "super_admin", modules: ["all"], admin: { from: () => ({ upsert, update }) } })
    const { POST } = await import("@/app/api/admin/team/route")
    expect((await POST(post({ action: "set_role", userId: "other", staffRole: "support" }))).status).toBe(200)
    expect(upsert).toHaveBeenCalledOnce()
  })
})

describe("SAML", () => {
  it("never signs anyone in from a posted response", async () => {
    const { NextRequest } = await import("next/server")
    const { POST } = await import("@/app/api/sso/iobm/saml/acs/route")
    const res = await POST(new NextRequest("http://localhost/api/sso/iobm/saml/acs", { method: "POST", body: "SAMLResponse=x" }))
    expect(res.status).toBe(303)
    expect(res.headers.get("location")).toContain("/iobm/login/student?error=")
  })
})

describe("SCIM active", () => {
  it("reads Azure's string values", () => {
    expect(scimActiveFromPatch({ Operations: [{ op: "Replace", path: "active", value: "False" }] })).toBe(false)
    expect(scimActiveFromPatch({ Operations: [{ op: "Replace", value: { active: "False" } }] })).toBe(false)
    expect(scimActiveFromPatch({ Operations: [{ op: "Replace", path: "active", value: "True" }] })).toBe(true)
    expect(scimActiveFromPatch({ active: false })).toBe(false)
  })
  it("changes nothing when the value is unclear", () => {
    expect(scimBoolean("nope")).toBeUndefined()
    expect(scimActiveFromPatch({ Operations: [{ op: "Replace", path: "displayName", value: "A" }] })).toBeUndefined()
    expect(scimActiveFromPatch(null)).toBeUndefined()
  })
})

describe("redirect after login", () => {
  it.each(["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "https://evil.com"])("rejects %j", (path) => {
    expect(safeInternalPath(path)).toBeNull()
    expect(isSameSitePath(path)).toBe(false)
  })
  it("keeps normal paths", () => {
    expect(safeInternalPath("/jobs/1?tab=a#b")).toBe("/jobs/1?tab=a#b")
  })
})

describe("campus nudges", () => {
  const setup = (isAdmin: boolean) => {
    const insert = vi.fn().mockResolvedValue({ error: null })
    const rows = [
      { id: "mine", university: "IoBM" },
      { id: "theirs", university: "LUMS" },
      { id: "blank", university: null },
    ]
    const select = () => ({ in: async (_: string, ids: string[]) => ({ data: rows.filter((r) => ids.includes(r.id)), error: null }) })
    mocks.campus.mockResolvedValue({ user: { id: "staff" }, university: "IoBM", isAdmin, admin: { from: () => ({ insert, select }) } })
    return insert
  }
  it("only messages students at the sender's campus", async () => {
    const insert = setup(false)
    const { POST } = await import("@/app/api/campus/nudges/route")
    const res = await POST(post({ university: "LUMS", title: "Hi", message: "Hello", studentIds: ["mine", "theirs", "blank"] }))
    expect((await res!.json()).sent).toBe(1)
    expect(insert.mock.calls[0][0]).toMatchObject([{ user_id: "mine", data: { university: "IoBM" } }])
  })
  it("sends nothing when no student is theirs", async () => {
    const insert = setup(false)
    const { POST } = await import("@/app/api/campus/nudges/route")
    expect((await POST(post({ title: "Hi", message: "Hello", studentIds: ["theirs"] })))!.status).toBe(403)
    expect(insert).not.toHaveBeenCalled()
  })
})

describe("PDF export", () => {
  it("doesn't fail on Urdu names", async () => {
    const pdf = await toPdf({ title: "طلبہ", sheets: [{ name: "Students", columns: ["name"], rows: [{ name: "محمد علی" }, { name: "Sara" }] }] })
    expect(pdf.length).toBeGreaterThan(500)
  })
})
