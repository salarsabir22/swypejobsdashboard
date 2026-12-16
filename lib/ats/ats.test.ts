import { describe, expect, it } from "vitest"
import { AtsError, greenhouseBoard, htmlToText, workdaySite } from "./index"

describe("greenhouseBoard", () => {
  it("accepts a name or a board link", () => {
    expect(greenhouseBoard("Acme")).toBe("acme")
    expect(greenhouseBoard("https://boards.greenhouse.io/acme")).toBe("acme")
    expect(greenhouseBoard("job-boards.greenhouse.io/acme/jobs/123")).toBe("acme")
  })
  it("rejects anything that isn't a board name", () => {
    expect(() => greenhouseBoard("acme/../x")).toThrow(AtsError)
    expect(() => greenhouseBoard("http://169.254.169.254/")).toThrow(AtsError)
  })
})

describe("workdaySite", () => {
  it("reads host, tenant and site", () => {
    expect(workdaySite("https://acme.wd5.myworkdayjobs.com/en-US/Careers")).toEqual({
      host: "acme.wd5.myworkdayjobs.com",
      tenant: "acme",
      site: "Careers",
    })
  })
  it("only allows https Workday hosts", () => {
    expect(() => workdaySite("https://evil.com/Careers")).toThrow(AtsError)
    expect(() => workdaySite("https://acme.wd5.myworkdayjobs.com.evil.com/Careers")).toThrow(AtsError)
    expect(() => workdaySite("http://acme.wd5.myworkdayjobs.com/Careers")).toThrow(AtsError)
    expect(() => workdaySite("https://acme.wd5.myworkdayjobs.com/")).toThrow(AtsError)
  })
})

describe("htmlToText", () => {
  it("turns escaped HTML into readable text", () => {
    expect(htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;/ul&gt;")).toBe("Hello & welcome\n• One")
  })
})
