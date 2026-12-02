import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it, vi } from "vitest"
import { getSwipedJobIds } from "./swiped-job-ids"

describe("getSwipedJobIds", () => {
  it("loads every page of persisted swipes", async () => {
    const ids = Array.from({ length: 1001 }, (_, index) => `job-${index}`)
    const query = {
      select: vi.fn(),
      eq: vi.fn(),
      order: vi.fn(),
      range: vi.fn(async (from: number, to: number) => ({
        data: ids.slice(from, to + 1).map((job_id) => ({ job_id })),
        error: null,
      })),
    }
    query.select.mockReturnValue(query)
    query.eq.mockReturnValue(query)
    query.order.mockReturnValue(query)

    const supabase = { from: vi.fn(() => query) } as unknown as SupabaseClient
    const result = await getSwipedJobIds(supabase, "student-1")

    expect(result).toHaveLength(1001)
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 999)
    expect(query.range).toHaveBeenNthCalledWith(2, 1000, 1999)
  })
})
