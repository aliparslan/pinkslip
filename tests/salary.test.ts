import { describe, expect, it } from "bun:test";
import { extractSalaryFromHtml, formatGreenhouseSalary, formatLeverSalary } from "@worker/adapters/salary";

describe("salary helpers", () => {
  it("extracts plain-text compensation ranges from ATS HTML", () => {
    const html = `
      <p>The estimated pay ranges for this role are as follows:</p>
      <ul>
        <li><span class="collapsed-field-text">CAD $132,640.00 - CAD $165,800.00</span></li>
      </ul>
      <p>Target Bonus Percentage is 12.5%</p>
    `;

    expect(extractSalaryFromHtml(html)).toBe("CAD $132,640.00 - CAD $165,800.00");
  });

  it("extracts shorthand salary ranges with k suffixes", () => {
    expect(extractSalaryFromHtml("<p>Compensation: $180k - $220k</p>")).toBe("$180k - $220k");
  });

  it("extracts Amazon-style currency-suffixed salary ranges", () => {
    expect(extractSalaryFromHtml(
      "USA, WA, Seattle - 129,300.00 - 223,600.00 USD annually"
    )).toBe("129,300.00 - 223,600.00 USD annually");
  });

  it("formats greenhouse structured ranges the way every screen writes pay", () => {
    expect(
      formatGreenhouseSalary({
        min_cents: 15000000,
        max_cents: 21000000,
        currency_type: "USD",
        title: "Base salary",
      })
    ).toBe("$150k–$210k");
  });

  it("drops a structured range whose top is a typo", () => {
    expect(
      formatGreenhouseSalary({
        min_cents: 15_240_500,
        max_cents: 17_930_015_200,
        currency_type: "USD",
        title: "Annual base salary range",
      })
    ).toBeNull();
  });

  it("formats lever structured ranges the way every screen writes pay", () => {
    expect(
      formatLeverSalary({
        min: 170000,
        max: 215000,
        currency: "USD",
        interval: "year",
      })
    ).toBe("$170k–$215k");
  });
});

describe("extractSalaryFromHtml with escaped markup", () => {
  it("reads a Greenhouse pay range whose markup arrives escaped", () => {
    const content = "&lt;div class=&quot;title&quot;&gt;Annual Salary Range&lt;/div&gt;&lt;div class=&quot;pay-range&quot;&gt;&lt;span&gt;$182,170&lt;/span&gt;&lt;span class=&quot;divider&quot;&gt;&amp;mdash;&lt;/span&gt;&lt;span&gt;$227,370 USD&lt;/span&gt;&lt;/div&gt;";
    expect(extractSalaryFromHtml(content)).toBe("$182,170 – $227,370");
  });

  it("leaves out a posting whose top is a typo", () => {
    expect(extractSalaryFromHtml("<p>$152,405 — $179,300,152</p>")).toBeNull();
  });
});
