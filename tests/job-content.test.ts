import { describe, expect, test } from "bun:test";
import { extractSalaryFromHtml, normalizedDescriptionHeadingLevel } from "../apps/webapp/src/features/jobs/job-content";

describe("extractSalaryFromHtml", () => {
  test("reads a range from tags without using a document", () => {
    expect(extractSalaryFromHtml("<p>Compensation: $180,000 - $220,000</p>")).toBe("$180,000 - $220,000");
    expect(extractSalaryFromHtml(
      "<ul><li><span>CAD $132,640.00 - CAD $165,800.00</span></li></ul>",
    )).toBe("CAD $132,640.00 - CAD $165,800.00");
  });

  test("reads Greenhouse markup that arrives entity-encoded", () => {
    const content = "&lt;div class=&quot;title&quot;&gt;Annual Salary Range&lt;/div&gt;&lt;div class=&quot;pay-range&quot;&gt;&lt;span&gt;$182,170&lt;/span&gt;&lt;span class=&quot;divider&quot;&gt;&amp;mdash;&lt;/span&gt;&lt;span&gt;$227,370 USD&lt;/span&gt;&lt;/div&gt;";
    expect(extractSalaryFromHtml(content)).toBe("$182,170—$227,370");
  });

  test("decodes spaces and dashes the way textContent does", () => {
    expect(extractSalaryFromHtml("Pay is $120,000&nbsp;-&nbsp;$160,000")).toBe("$120,000 - $160,000");
    expect(extractSalaryFromHtml("$100,000&nbsp-&nbsp$120,000")).toBe("$100,000 - $120,000");
    expect(extractSalaryFromHtml("<span>$150,000</span><span>&#151;</span><span>$180,000</span>")).toBe("$150,000—$180,000");
    expect(extractSalaryFromHtml("&pound;90,000 - &pound;110,000")).toBe("£90,000 - £110,000");
    expect(extractSalaryFromHtml("&pound100,000 - &euro120,000")).toBeNull();
  });

  test("ignores ranges that are not in the text", () => {
    expect(extractSalaryFromHtml('<img alt="$150,000 - $180,000"><p>Competitive</p>')).toBeNull();
    expect(extractSalaryFromHtml("<!-- $150,000 - $180,000 --><p>$110,000 - $130,000</p>")).toBe("$110,000 - $130,000");
    expect(extractSalaryFromHtml("<template>$100,000 - $120,000</template>")).toBeNull();
    expect(extractSalaryFromHtml("<p>$100,000<br>-<br>$200,000</p>")).toBe("$100,000-$200,000");
  });

  test("keeps the first two distinct ranges, including text inside script", () => {
    expect(extractSalaryFromHtml("<p>$10,000 - $20,000</p><p>$30,000 - $40,000</p><p>$50,000 - $60,000</p>"))
      .toBe("$10,000 - $20,000 · $30,000 - $40,000");
    expect(extractSalaryFromHtml("<script>var pay = '$150,000 - $180,000';</script><p>$110,000 - $130,000</p>"))
      .toBe("$150,000 - $180,000 · $110,000 - $130,000");
  });

  test("drops an empty posting and a range whose digits stay under 1000", () => {
    expect(extractSalaryFromHtml(null)).toBeNull();
    expect(extractSalaryFromHtml("")).toBeNull();
    expect(extractSalaryFromHtml("<p>$180k - $220k</p>")).toBeNull();
    expect(extractSalaryFromHtml("<p>$95,000/yr</p>")).toBe("$95,000/yr");
  });
});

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
