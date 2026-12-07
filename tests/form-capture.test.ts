import { describe, expect, it } from "bun:test";
import { capturedForm, formCapturePrefix } from "../worker/apply/form-capture";
import type { FormControl } from "../shared/application-form";

const control = (ref: string, value: FormControl["value"], extra: Partial<FormControl> = {}): FormControl => ({
  ref, kind: "text", label: ref, required: true, options: [], searchable: false, value, ...extra,
});

describe("keeping a page for answer tests", () => {
  it("keeps questions and choices, never what a box held", () => {
    const form = capturedForm("job-1", [
      control("Email", "someone@example.com"),
      control("Phone", ""),
      control("Skills", ["Go", "Rust"], { kind: "checkboxes", options: ["Go", "Rust", "C"] }),
      control("School", null, { kind: "combobox", options: Array.from({ length: 1_500 }, (_, index) => `School ${index}`) }),
    ], new Date("2026-12-07T12:00:00Z"));

    expect(JSON.stringify(form)).not.toContain("someone@example.com");
    expect(form.controls.map((item) => item.filled)).toEqual([true, false, true, false]);
    expect(form.controls[2]).not.toHaveProperty("value");
    expect(form.controls[3]!.options).toHaveLength(1_000);
    expect(form).toMatchObject({ at: "2026-12-07T12:00:00.000Z", jobId: "job-1" });
  });

  it("files under the person's apply folder, which account deletion clears", () => {
    expect(formCapturePrefix("u1")).toBe("apply/u1/forms/");
  });
});
