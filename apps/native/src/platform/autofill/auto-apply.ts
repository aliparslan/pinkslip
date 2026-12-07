import type { ApiClient } from "@pinkslip/core/api";
import { File } from "expo-file-system";
import { localResumeFile } from "../resume-file";
import { workdayAccounts } from "./workday-account";
import { runAutoApply, type ApplicationBrowserSession, type AutoApplyOptions, type ResumeUpload } from "./auto-apply-loop";

export type { ApplicationBrowserSession, AutoApplyResult, FillProgress, FormBlank } from "./auto-apply-loop";

async function resumeForUpload(): Promise<ResumeUpload | null> {
  const kept = localResumeFile();
  if (!kept) return null;
  try { return { name: kept.name, base64: await new File(kept.uri).base64() }; } catch { return null; }
}

export function autoApply(api: ApiClient, browser: ApplicationBrowserSession, options: AutoApplyOptions) {
  return runAutoApply(api, browser, { ...options, workdayAccount: options.workdayPages ? workdayAccounts(api) : undefined }, resumeForUpload);
}
