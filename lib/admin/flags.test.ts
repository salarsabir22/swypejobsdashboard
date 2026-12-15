import { describe, expect, it } from "vitest"
import { isTestListing, jobFlags, jobQualityScore, looksLikeGibberish, salaryLooksWrong } from "@/lib/admin/flags"

// Real examples from the live jobs table (Dec 2026) that used to score 90.
const MASH_1 = "Test test bkkkkkkkkkhhhhhhhhhhhh dgd gd dgd dg dg. dgd gd gd gdgd d dg dgd gd gd gd gd gd gd dg dgdg gd dg dg dg dgd gd gd dg dg dgdgd"
const MASH_2 = "wqfacqwsafc,nkwmqfddddddddddddddddddddddddddddddddddddddddddddddddd;wqnfck;lqwlfnc;kqfncqwfcqkf;qfc;kqfc"
const MASH_3 = "oahsjkckasckbckcbkakcakc kjnljkndwqwlnlanb jnbjnbbbbbbbbbbjbkkkkkkkkjkjbkkkkkkkkkkjkbbbbbbbbbjkbjbbjk"
const BLAH = "- Blah blaha blaha balauah blahaha a\n- bklaha blaha blaha bllah"
const REAL =
  "First engineering seat after graduation. You will own a service slice, review pull requests with a senior, and ship to a US client on a two-week cadence. CS and SE graduates from IoBM welcome; we pair you with a mentor for the first quarter and expect you to present a demo every sprint."

describe("looksLikeGibberish", () => {
  it("catches keyboard mashing", () => {
    expect(looksLikeGibberish(MASH_1)).toBe(true)
    expect(looksLikeGibberish(MASH_2)).toBe(true)
    expect(looksLikeGibberish(MASH_3)).toBe(true)
  })
  it("leaves real copy, acronyms and links alone", () => {
    expect(looksLikeGibberish(REAL)).toBe(false)
    expect(looksLikeGibberish("Build the FP&A pack in SQL and Excel for the FMCG team in Karachi, then present it.")).toBe(false)
    expect(looksLikeGibberish("Apply at https://careers.example.com/jobs/2026/graduate-financial-analyst-karachi today.")).toBe(false)
    expect(looksLikeGibberish("")).toBe(false)
  })
})

describe("isTestListing", () => {
  it("catches test and seed text", () => {
    expect(isTestListing("QA TEST listing - do not apply")).toBe(true)
    expect(isTestListing(BLAH)).toBe(true)
    expect(isTestListing("Accounts Associate at a growing team. Role #127 in this pilot seed.")).toBe(true)
    expect(isTestListing("Sample listing for demos (Indus Ledger Group). You will work with the finance team.")).toBe(true)
  })
  it("does not flag real QA/testing roles", () => {
    expect(isTestListing("QA / Test Engineer Intern")).toBe(false)
    expect(isTestListing("Write test cases for a live client build and log bugs in Jira.")).toBe(false)
  })
})

describe("jobQualityScore", () => {
  const complete = { salary_min: 80000, required_skills: ["Excel"], location: "Karachi" }
  it("caps gibberish and test listings low even with pay, skills and location", () => {
    expect(jobQualityScore({ title: "SQL Analyst", description: MASH_1, ...complete })).toBeLessThanOrEqual(15)
    expect(jobQualityScore({ title: "QA TEST listing - do not apply", description: MASH_3, ...complete })).toBeLessThanOrEqual(10)
    expect(jobQualityScore({ title: "Front Engineer Intern", description: BLAH, ...complete })).toBeLessThanOrEqual(10)
  })
  it("keeps a real, complete listing high", () => {
    expect(jobQualityScore({ title: "Junior Software Engineer", description: REAL, ...complete })).toBeGreaterThanOrEqual(75)
  })
  it("marks down an implausible salary", () => {
    const base = { title: "Junior Software Engineer", description: REAL, required_skills: ["Go"], location: "Karachi" }
    expect(jobQualityScore({ ...base, salary_min: 80 })).toBeLessThan(jobQualityScore({ ...base, salary_min: 80000 }))
    expect(salaryLooksWrong({ salary_min: 80 })).toBe(true)
    expect(salaryLooksWrong({ salary_min: 80000 })).toBe(false)
    expect(salaryLooksWrong({})).toBe(false)
  })
})

describe("jobFlags", () => {
  it("adds test and gibberish flags next to scam checks", () => {
    expect(jobFlags(`SQL Analyst ${MASH_1}`)).toEqual(expect.arrayContaining(["test_listing", "gibberish"]))
    expect(jobFlags(`Junior Software Engineer ${REAL}`)).toEqual([])
  })
})
