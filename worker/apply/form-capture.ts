import type { FormControl } from "../../shared/application-form";

/**
 * Admin-only copies of the pages Pinkslip reads, for testing answer models
 * against real forms (scripts/benchmarks/form_answers.ts). Questions and
 * choices only: what a box already held is never kept, just that it held
 * something. Kept under apply/<userId>/, so deleted with the account.
 */

export interface CapturedForm {
  at: string;
  jobId: string | null;
  controls: Array<Omit<FormControl, "value"> & { filled: boolean }>;
}

/** A school or country list is kept in full up to here. */
const MAX_OPTIONS = 1_000;

export const formCapturePrefix = (userId: string) => `apply/${userId}/forms/`;

export function capturedForm(jobId: string | null, controls: FormControl[], now: Date): CapturedForm {
  return {
    at: now.toISOString(),
    jobId,
    controls: controls.map(({ value, options, ...control }) => ({
      ...control,
      options: options.slice(0, MAX_OPTIONS),
      filled: Array.isArray(value) ? value.length > 0 : Boolean(value?.trim()),
    })),
  };
}

export async function captureForm(bucket: R2Bucket, userId: string, jobId: string | null, controls: FormControl[], now = new Date()) {
  const form = capturedForm(jobId, controls, now);
  await bucket.put(`${formCapturePrefix(userId)}${form.at}-${crypto.randomUUID().slice(0, 8)}.json`, JSON.stringify(form), {
    httpMetadata: { contentType: "application/json" },
  });
}

/** A Workday menu Pinkslip couldn't fill, as markup, closed and open. */
export interface MenuSnapshot {
  host: string;
  label: string;
  closed: string;
  field: string;
  popup: string;
  rows: number;
}

const MAX_MARKUP = 200_000;

export function parseMenuSnapshot(body: unknown): MenuSnapshot | null {
  if (!body || typeof body !== "object") return null;
  const value = body as Record<string, unknown>;
  const text = (key: string, max: number) => typeof value[key] === "string" ? (value[key] as string).slice(0, max) : "";
  const host = text("host", 100);
  if (!/^[a-z0-9.-]+\.myworkdayjobs\.com$/.test(host)) return null;
  return { host, label: text("label", 300), closed: text("closed", MAX_MARKUP), field: text("field", MAX_MARKUP), popup: text("popup", MAX_MARKUP), rows: Number(value.rows) || 0 };
}

export async function captureMenu(bucket: R2Bucket, userId: string, snapshot: MenuSnapshot, now = new Date()) {
  await bucket.put(`apply/${userId}/menus/${now.toISOString()}-${crypto.randomUUID().slice(0, 8)}.json`, JSON.stringify({ at: now.toISOString(), ...snapshot }), {
    httpMetadata: { contentType: "application/json" },
  });
}
