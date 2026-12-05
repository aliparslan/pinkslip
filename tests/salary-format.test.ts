import { describe, it, expect } from "bun:test";
import { formatCompactSalaryText, normalizeSalaryText } from "../packages/core/src/job-format";

describe("normalizeSalaryText", () => {
  it("normalizes spaced hyphens to a bare en dash", () => {
    expect(normalizeSalaryText("$162,000 - $260,000")).toBe("$162,000–$260,000");
  });

  it("normalizes spaced en dashes", () => {
    expect(normalizeSalaryText("$114,000 – $184,000")).toBe("$114,000–$184,000");
  });

  it("normalizes em dashes and 'to'", () => {
    expect(normalizeSalaryText("$120,000—$150,000")).toBe("$120,000–$150,000");
    expect(normalizeSalaryText("120K to 150K")).toBe("120K–150K");
  });

  it("collapses whitespace and currency gaps", () => {
    expect(normalizeSalaryText("$ 114,000  -  $ 184,000")).toBe("$114,000–$184,000");
  });

  it("keeps only numeric salary content", () => {
    expect(normalizeSalaryText("$95,000/yr")).toBe("$95,000/yr");
    expect(normalizeSalaryText("Up to $184,000 plus bonus")).toBe("$184,000");
    expect(normalizeSalaryText("Offers Commission")).toBeNull();
  });

  it("removes equity callouts", () => {
    expect(normalizeSalaryText("$148,159–$200,451 • Offers Equity"))
      .toBe("$148,159–$200,451");
    expect(normalizeSalaryText("Offers Equity")).toBeNull();
    expect(normalizeSalaryText("$148,159–$200,451 • Offers Commission"))
      .toBe("$148,159–$200,451");
    expect(normalizeSalaryText("$148,159–$200,451 (Base salary)"))
      .toBe("$148,159–$200,451");
  });

  it("uses compact primary salary bands in feed rows", () => {
    expect(formatCompactSalaryText("$148,159–$200,451 • Offers Equity"))
      .toBe("$148k–$200k");
    expect(formatCompactSalaryText("$165,000–$225,000 · $146,000–$206,000"))
      .toBe("$165k–$225k");
    expect(formatCompactSalaryText("$50–$80/hr")).toBe("$50–$80/hr");
  });

  it("passes through null and empty", () => {
    expect(normalizeSalaryText(null)).toBeNull();
    expect(normalizeSalaryText("  ")).toBeNull();
  });
});

describe("salary feed quirks", () => {
  it("moves a trailing currency code in front of each amount", () => {
    expect(normalizeSalaryText("144,000 - 194,000 USD annually")).toBe("$144,000–$194,000");
    expect(formatCompactSalaryText("144,000 - 194,000 USD")).toBe("$144k–$194k");
    expect(normalizeSalaryText("$182,170 - $227,370 USD")).toBe("$182,170–$227,370");
  });

  it("drops a trailing comma after the last amount", () => {
    expect(normalizeSalaryText("$185,000 - $278,000,")).toBe("$185,000–$278,000");
    expect(formatCompactSalaryText("$185,000 - $278,000, plus equity")).toBe("$185k–$278k");
  });

  it("drops a range whose top is a typo instead of showing it", () => {
    expect(formatCompactSalaryText("$152,405 – $179,300,152")).toBeNull();
  });
});
