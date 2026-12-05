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
  test("reads a range from markup without a document", () => {
    const html = `
      <p>The estimated pay ranges for this role are as follows:</p>
      <ul>
        <li><span class="collapsed-field-text">CAD $132,640.00 - CAD $165,800.00</span></li>
      </ul>
    `;
    expect(extractSalaryFromHtml(html)).toBe("CAD $132,640.00 - CAD $165,800.00");
  });

  test("joins amounts that sit in neighbouring tags", () => {
    expect(extractSalaryFromHtml("<span>$182,170</span><span>&mdash;</span><span>$227,370</span>"))
      .toBe("$182,170—$227,370");
  });

  test("reads a Greenhouse body that arrives entity-encoded", () => {
    const content = "&lt;div class=&quot;title&quot;&gt;Annual Salary Range&lt;/div&gt;&lt;div class=&quot;pay-range&quot;&gt;&lt;span&gt;$182,170&lt;/span&gt;&lt;span class=&quot;divider&quot;&gt;&amp;mdash;&lt;/span&gt;&lt;span&gt;$227,370 USD&lt;/span&gt;&lt;/div&gt;";
    expect(extractSalaryFromHtml(content)).toBe("$182,170—$227,370");
  });

  test("ignores pay hidden in attributes, comments, and templates", () => {
    expect(extractSalaryFromHtml("<img alt=\"$180,000 - $220,000\"><p>No pay listed</p>")).toBeNull();
    expect(extractSalaryFromHtml("<!-- $180,000 - $220,000 --><p>$150,000 - $170,000</p>")).toBe("$150,000 - $170,000");
    expect(extractSalaryFromHtml("<template>$999,999 - $888,888</template><p>$180,000 - $220,000</p>")).toBe("$180,000 - $220,000");
  });

  test("keeps the first two distinct ranges", () => {
    const html = "<p>$100,000 - $120,000</p><p>$200,000 - $250,000</p><p>$300,000 - $350,000</p>";
    expect(extractSalaryFromHtml(html)).toBe("$100,000 - $120,000 · $200,000 - $250,000");
  });

  test("leaves a shorthand range under the floor", () => {
    expect(extractSalaryFromHtml("<p>$180k - $220k</p>")).toBeNull();
  });
});
