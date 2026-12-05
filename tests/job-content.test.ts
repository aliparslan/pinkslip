import { describe, expect, test } from "bun:test";
import { extractSalaryFromHtml, normalizedDescriptionHeadingLevel } from "../apps/webapp/src/features/jobs/job-content";

describe("normalizedDescriptionHeadingLevel", () => {
  test("moves an ATS h1 outline below the app-owned h2", () => {
    expect(normalizedDescriptionHeadingLevel(1, 1)).toBe(3);
    expect(normalizedDescriptionHeadingLevel(2, 1)).toBe(4);
    expect(normalizedDescriptionHeadingLevel(4, 1)).toBe(6);
  });

  test("preserves an outline that already begins below the app section", () => {
    expect(normalizedDescriptionHeadingLevel(3, 3)).toBe(3);
    expect(normalizedDescriptionHeadingLevel(5, 3)).toBe(5);
  });

  test("caps deeply nested headings at h6", () => {
    expect(normalizedDescriptionHeadingLevel(6, 2)).toBe(6);
  });
});

describe("extractSalaryFromHtml", () => {
  const cases: Array<[string, string | null]> = [
    ["", null],
    ["<p>No numbers here</p>", null],
    ["<p>Compensation: $180k - $220k</p>", null],
    ["<p>$50 - $75 an hour</p>", null],
    ["<p>$12/hr</p>", null],
    ["<span class=\"collapsed-field-text\">CAD $132,640.00 - CAD $165,800.00</span>", "CAD $132,640.00 - CAD $165,800.00"],
    ["<p>$180,000/year</p>", "$180,000/year"],
    ["<p>$100,000&nbsp;-&nbsp;$200,000</p>", "$100,000 - $200,000"],
    ["<p>$100,000&mdash;$200,000</p>", "$100,000—$200,000"],
    ["<p>$100,000&#151;$200,000</p>", "$100,000—$200,000"],
    ["<br>$120,000<br>-<br>$140,000", "$120,000-$140,000"],
    ["Pay < $150,000 - $180,000 > now", "$150,000 - $180,000"],
    ["<!-- $100,000 - $200,000 --><p>$150,000 - $180,000</p>", "$150,000 - $180,000"],
    ["<div data-pay=\"$100,000 - $200,000\">Base $150,000 - $180,000</div>", "$150,000 - $180,000"],
    ["<template>$100,000 - $200,000</template>after $140,000 - $160,000", "$140,000 - $160,000"],
    ["<script>$100,000 &ndash; $200,000</script><p>$150,000 - $180,000</p>", "$150,000 - $180,000"],
    ["<textarea>$100,000 &ndash; $200,000</textarea>", "$100,000 – $200,000"],
    ["<p>$100,000 &amp;mdash; $200,000</p>", null],
    ["&lt;p&gt;$100,000 &amp;mdash; $200,000&lt;/p&gt;", "$100,000 — $200,000"],
    ['&lt;span&gt;$182,170&lt;/span&gt;&lt;span class=&quot;divider&quot;&gt;&amp;mdash;&lt;/span&gt;&lt;span&gt;$227,370&lt;/span&gt;', "$182,170—$227,370"],
    ["<p>Price &lt;span&gt;$999,999 - $888,888&lt;/span&gt; and $150,000 - $180,000</p>", "$999,999 - $888,888 · $150,000 - $180,000"],
    ["<p>&pound;80,000 - &pound;100,000</p>", "£80,000 - £100,000"],
    ["&dollar;150,000 - &dollar;180,000", "$150,000 - $180,000"],
    ["<p>$100,000 - $120,000</p><p>$140,000 - $160,000</p><p>$180,000 - $200,000</p>", "$100,000 - $120,000 · $140,000 - $160,000"],
    ["<p>$100,000 - $120,000</p><p>$100,000 - $120,000</p>", "$100,000 - $120,000"],
    ["<span $100,000 - $200,000", null],
  ];

  test("reads the same salaries the browser text would", () => {
    for (const [html, salary] of cases) {
      expect({ html, salary: extractSalaryFromHtml(html) }).toEqual({ html, salary });
      expect(extractSalaryFromHtml(html)).toBe(salary);
    }
    expect(extractSalaryFromHtml(null)).toBeNull();
    expect(extractSalaryFromHtml(undefined)).toBeNull();
  });
});
