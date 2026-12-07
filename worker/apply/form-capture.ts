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
