import { describe, expect, it } from "vitest"
import { strFromU8, unzipSync } from "fflate"
import { htmlToDocx } from "./docx"

describe("htmlToDocx", () => {
  it("builds a Word package that embeds the HTML", () => {
    const files = unzipSync(htmlToDocx("<html><body><h1>Ayesha</h1></body></html>"))
    expect(Object.keys(files).sort()).toEqual(
      ["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/chunk.html", "word/document.xml"].sort()
    )
    expect(strFromU8(files["word/document.xml"])).toContain('<w:altChunk r:id="htmlChunk"/>')
    expect(strFromU8(files["word/chunk.html"])).toContain("<h1>Ayesha</h1>")
  })
})
