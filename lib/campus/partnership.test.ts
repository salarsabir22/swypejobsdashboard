import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown>
const db: Record<string, Row[]> = {}

/** Just enough of the Supabase query builder for partnership.ts. */
function query(table: string) {
  const filters: ((row: Row) => boolean)[] = []
  let write: ((rows: Row[]) => void) | null = null
  const matched = () => (db[table] ||= []).filter((row) => filters.every((f) => f(row)))
  const run = () => {
    if (write) write(matched())
    return { data: matched(), error: null }
  }
  const api = {
    select: () => api,
    order: () => api,
    limit: () => api,
    eq: (key: string, value: unknown) => (filters.push((row) => row[key] === value), api),
    like: (key: string, pattern: string) => {
      const re = new RegExp(`^${pattern.split("%").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`)
      filters.push((row) => re.test(String(row[key])))
      return api
    },
    insert: (row: Row) => ((db[table] ||= []).push({ id: `${table}-${db[table].length}`, ...row }), api),
    update: (patch: Row) => ((write = (rows) => rows.forEach((row) => Object.assign(row, patch))), api),
    maybeSingle: async () => ({ data: run().data[0] || null, error: null }),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(run()).then(resolve),
  }
  return api
}

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: query }) }))

import {
  isCampusPartnershipActive,
  listActiveEmployerPartnerUniversities,
  listEmployerPartnerships,
  listPartnershipRequests,
  requestCampusPartnership,
  setCampusPartnershipStatus,
} from "@/lib/campus/partnership"

const university = "Test University"
const employer = { university, subject: "employer" as const, userId: "emp-1" }

describe("employer partnership requests", () => {
  beforeEach(() => {
    for (const key of Object.keys(db)) delete db[key]
  })

  it("stays pending and unlocks nothing until the campus accepts", async () => {
    await requestCampusPartnership({ university, employerId: "emp-1", message: "Hi" })
    expect(await isCampusPartnershipActive(employer)).toBe(false)
    expect(await listActiveEmployerPartnerUniversities("emp-1")).toEqual([])
    expect((await listPartnershipRequests(university)).map((r) => [r.userId, r.message])).toEqual([["emp-1", "Hi"]])
    expect((await listEmployerPartnerships("emp-1")).map((r) => r.status)).toEqual(["pending"])
    expect(await requestCampusPartnership({ university, employerId: "emp-1", message: null })).toEqual({ already: "pending" })

    await setCampusPartnershipStatus({ ...employer, status: "active", actorId: "staff-1" })
    expect(await isCampusPartnershipActive(employer)).toBe(true)
    expect(await listActiveEmployerPartnerUniversities("emp-1")).toHaveLength(1)
    expect(await listPartnershipRequests(university)).toEqual([])
    expect((await listEmployerPartnerships("emp-1")).map((r) => r.status)).toEqual(["active"])
  })

  it("shows a declined request and lets the employer ask again", async () => {
    await requestCampusPartnership({ university, employerId: "emp-1", message: null })
    await setCampusPartnershipStatus({ ...employer, status: "declined", actorId: "staff-1" })
    expect(await isCampusPartnershipActive(employer)).toBe(false)
    expect((await listEmployerPartnerships("emp-1")).map((r) => r.status)).toEqual(["declined"])
    expect(await requestCampusPartnership({ university, employerId: "emp-1", message: null })).toEqual({ already: null })
    expect(await listPartnershipRequests(university)).toHaveLength(1)
  })

  it("does not treat a saved record without a partner row as a partnership", async () => {
    db.campus_saved_views = [
      {
        id: "forged",
        path: `__campus_partnership__/employer/${university}/emp-1`,
        filters: { type: "campus_partnership", subject: "employer", university, userId: "emp-1", status: "active" },
      },
    ]
    expect(await isCampusPartnershipActive(employer)).toBe(false)
  })
})
