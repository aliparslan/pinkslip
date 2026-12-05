import { describe, expect, it } from "bun:test";
import { flattenHtml } from "../shared/html-text";
import { checkFlattenOrder } from "../scripts/check-repo-rules";

const escaped = "&lt;li&gt;Bachelor's or Ph.D.&lt;/li&gt;";

describe("flattenHtml", () => {
  it("decodes an escaped tag before stripping it", () => {
    expect(flattenHtml(escaped)).toBe("Bachelor's or Ph.D.");
    expect(flattenHtml("<p>Bachelor's or Ph.D.</p>")).toBe("Bachelor's or Ph.D.");
    expect(flattenHtml("&amp;lt;li&amp;gt;kept&amp;lt;/li&amp;gt;")).toBe("&lt;li&gt;kept&lt;/li&gt;");
  });
});

describe("tag strip order", () => {
  it("fails the copies that stripped tags first", () => {
    const eventImport = `function plain(value: string, max: number): string {
  const flat = decodeEntities(value.replace(/<[^>]+>/g, " ")).replace(/\\s+/g, " ").trim();
  return flat;
}`;
    const forms = `function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\\"")
    .replace(/&#39;/g, "'")
    .slice(0, 500);
}`;
    expect(checkFlattenOrder("worker/event-import.ts", eventImport)[0]).toContain("flattenHtml");
    expect(checkFlattenOrder("worker/apply/forms.ts", forms)[0]).toContain("flattenHtml");
  });

  it("allows a strip that follows the &lt; decode", () => {
    const salary = `function normalizeHtmlText(html: string): string {
  return html
    .replace(/&lt;/gi, "<")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&");
}`;
    expect(checkFlattenOrder("worker/adapters/salary.ts", salary)).toEqual([]);
    expect(checkFlattenOrder("shared/html-text.ts", `export function flattenHtml(value: string) {
  return value.replace(/&lt;/gi, "<").replace(/<[^>]+>/g, " ");
}`)).toEqual([]);
  });
});
