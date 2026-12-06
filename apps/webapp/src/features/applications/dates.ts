import { stageDateHasTime, stageDateToSend, stageDateValue } from "@pinkslip/core/application-facts";
import type { ApplicationStage } from "@pinkslip/core/api";

const pad = (value: number) => String(value).padStart(2, "0");
const day = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function stageDateField(stage: ApplicationStage, stored: string | null): string {
  if (!stored) return "";
  const date = stageDateValue(stored);
  return stageDateHasTime(stage) ? `${day(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day(date);
}

export function stageDateFromField(stage: ApplicationStage, value: string): string | null {
  if (!value) return null;
  const withTime = stageDateHasTime(stage);
  const date = new Date(withTime ? value : `${value}T00:00`);
  return Number.isNaN(date.getTime()) ? null : stageDateToSend(date, withTime);
}

export const stepDayField = (occurredAt: string) => day(new Date(occurredAt));

export function stepDayFromField(value: string): string | null {
  const date = new Date(`${value}T00:00`);
  return value && !Number.isNaN(date.getTime()) ? stageDateToSend(date, false) : null;
}
