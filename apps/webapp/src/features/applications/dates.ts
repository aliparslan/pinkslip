import { stageDateHasTime, stageDateToSend, stageDateValue } from "@pinkslip/core/application-facts";
import type { ApplicationStage } from "@pinkslip/core/api";

const pad = (value: number) => String(value).padStart(2, "0");
const day = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** A stored stage date as its field shows it: the day, or the day and time
 * for a stage that has one (an interview). */
export function stageDateField(stage: ApplicationStage, stored: string | null): string {
  if (!stored) return "";
  const date = stageDateValue(stored);
  return stageDateHasTime(stage) ? `${day(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day(date);
}

/** The field's value as the API stores it; null clears the date. */
export function stageDateFromField(stage: ApplicationStage, value: string): string | null {
  if (!value) return null;
  const withTime = stageDateHasTime(stage);
  const date = new Date(withTime ? value : `${value}T00:00`);
  return Number.isNaN(date.getTime()) ? null : stageDateToSend(date, withTime);
}

/** A step's day as its field shows it. */
export const stepDayField = (occurredAt: string) => day(new Date(occurredAt));

/** The field's day as the API takes it for a step. */
export function stepDayFromField(value: string): string | null {
  const date = new Date(`${value}T00:00`);
  return value && !Number.isNaN(date.getTime()) ? stageDateToSend(date, false) : null;
}
