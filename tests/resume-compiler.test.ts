import { describe, expect, test } from "bun:test";
import { compileTypstSource } from "../services/resume-compiler/server";

describe("isolated resume compiler", () => {
  // Typst stamps a PDF with the second it was compiled unless the document
  // says it has no date, so a dated source differs across a second's edge.
  test("reproduces identical PDF bytes for identical undated source", async () => {
    const source = '#set document(date: none)\n#set text(font: "Source Sans 3", size: 11pt)\nHello Pinkslip';
    const first = await compileTypstSource(source);
    const second = await compileTypstSource(source);
    expect(new TextDecoder().decode(first.pdf.slice(0, 5))).toBe("%PDF-");
    expect(first.sourceSha256).toBe(second.sourceSha256);
    expect(first.pdfSha256).toBe(second.pdfSha256);
    expect(first.pdf).toEqual(second.pdf);
  }, 30_000);

  test("rejects empty input", async () => {
    await expect(compileTypstSource("  ")).rejects.toThrow("empty");
  });
});
