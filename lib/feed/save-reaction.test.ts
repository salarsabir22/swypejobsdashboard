import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { saveReaction } from "./save-reaction"

type Result = { data?: unknown[] | null; error: { message: string } | null }

/** Answers each write in turn and records which writes were made. */
function fakeDb(results: Result[]) {
  const calls: string[] = []
  const write = (name: string) => () => {
    calls.push(name)
    const result = results.shift() ?? { error: null }
    const query = { eq: () => query, select: () => query, then: (done: (r: Result) => unknown) => Promise.resolve(result).then(done) }
    return query
  }
  const db = { from: () => ({ update: write("update"), insert: write("insert"), delete: write("delete") }) }
  return { db: db as unknown as SupabaseClient, calls }
}
const base = { postId: "p", userId: "u" }

describe("saveReaction (DEV-16)", () => {
  it("replaces the reaction when the update silently changes nothing", async () => {
    const { db, calls } = fakeDb([{ data: [], error: null }])
    expect(await saveReaction(db, { ...base, reaction: "love", existing: true })).toBe(true)
    expect(calls).toEqual(["update", "delete", "insert"])
  })

  it("reports a reaction that could not be saved", async () => {
    const { db, calls } = fakeDb([{ error: { message: "permission denied" } }])
    expect(await saveReaction(db, { ...base, reaction: "like", existing: false })).toBe(false)
    expect(calls).toEqual(["insert"])
  })

  it("updates in place when it can", async () => {
    const { db, calls } = fakeDb([{ data: [{ post_id: "p" }], error: null }])
    expect(await saveReaction(db, { ...base, reaction: "funny", existing: true })).toBe(true)
    expect(calls).toEqual(["update"])
  })
})
