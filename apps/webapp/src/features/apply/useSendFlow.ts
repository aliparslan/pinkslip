import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@pinkslip/core/api";
import { askedNeeds, followedSend, refusal, sendButtonState, sheetCanAsk, stoppable } from "@pinkslip/core/send-facts";
import type { ApplyState } from "@pinkslip/core/apply-state";
import {
  queryKeys, useAnswerSend, useApplySends, useResumeProfile, useSendCode, useSendResume, useStartSend, useStopSend, useUploadSendResume,
} from "@pinkslip/data";
import { SENDABLE_ATS } from "@pinkslip/domain/auto-apply";
import { toast } from "../../kit";
import { loadResumeBytes } from "../resume/resume-file";
import { useGettingCode } from "./code-wait";

/** A job Pinkslip's own browser can send: a Greenhouse or Ashby form that's
 * still open and not applied to. */
export function sendableJob(job: { source_type?: string | null }, { applied, closed }: { applied: boolean; closed: boolean }) {
  return !applied && !closed && SENDABLE_ATS.has(job.source_type ?? "");
}

/** What a refused start says: a toast, or Resume when there is none. */
function explainRefusal(error: unknown, company: string, navigate: ReturnType<typeof useNavigate>, retry: () => void) {
  const code = error instanceof ApiError ? error.code : undefined;
  const data = error instanceof ApiError ? error.data as { limit?: number; resets_at?: string } | undefined : undefined;
  const outcome = refusal(code, company, data);
  if (outcome.kind === "resume") {
    toast.show("Add your resume to send applications");
    void navigate({ to: "/you/resume" });
  } else if (outcome.error) {
    toast.error(outcome.message, outcome.retry ? { action: { label: "Try again", run: retry } } : {});
  } else {
    toast.warning(outcome.message);
  }
  return code;
}

/** Sends need their own copy of the resume on the server; the first one
 * uploads the PDF this browser kept when it was imported. False when there's
 * none to upload. Counterpart of the app's `useEnsureSendResume`. */
function useEnsureSendResume(enabled: boolean) {
  const server = useSendResume(enabled);
  const upload = useUploadSendResume();
  return async (): Promise<boolean> => {
    if (server.data ?? (await server.refetch()).data) return true;
    const local = await loadResumeBytes();
    if (!local) return false;
    await upload.mutateAsync({ pdf: local.bytes, name: local.name });
    return true;
  };
}

/** Uploads the resume when the server has none; on false the caller stops. */
async function readyResume(ensure: () => Promise<boolean>, navigate: ReturnType<typeof useNavigate>): Promise<boolean> {
  try {
    if (await ensure()) return true;
    toast.show("Add your resume to send applications");
    void navigate({ to: "/you/resume" });
  } catch {
    toast.error("Couldn't add your resume for sends. Try again.");
  }
  return false;
}

/**
 * Starts a real send or a Check first, uploading the resume first if the
 * server has none. With no PDF in this browser either, it opens Resume. A
 * refusal says why in a toast. Counterpart of the app's `useBeginSend`
 * (apps/native/src/features/redesign/sends/useSendFlow.tsx).
 */
function useBeginSend(enabled: boolean) {
  const start = useStartSend();
  const ensureResume = useEnsureSendResume(enabled);
  const navigate = useNavigate();
  const begin = async (jobId: string, company: string, dryRun: boolean): Promise<void> => {
    if (!await readyResume(ensureResume, navigate)) return;
    start.mutate({ jobId, dryRun }, {
      onError: (error) => explainRefusal(error, company, navigate, () => void begin(jobId, company, dryRun)),
    });
  };
  return { begin, starting: start.isPending };
}

/**
 * Several jobs at once, one after another (several picked in the Jobs list).
 * Stops at the first refusal that would be every job's (no resume, the day's
 * limit); another job's own refusal says so and the rest go on. The server
 * runs one application per company at a time.
 */
export function useStartSends(enabled: boolean) {
  const start = useStartSend();
  const ensureResume = useEnsureSendResume(enabled);
  const navigate = useNavigate();
  return async (jobs: readonly { id: string; company: string }[]): Promise<void> => {
    if (!await readyResume(ensureResume, navigate)) return;
    for (const job of jobs) {
      try {
        await start.mutateAsync({ jobId: job.id, dryRun: false });
      } catch (error) {
        const code = explainRefusal(error, job.company, navigate, () => void start.mutate({ jobId: job.id, dryRun: false }));
        if (code === "limit_reached" || code === "no_resume") return;
      }
    }
  };
}

/**
 * Auto-apply's sends on the job pane, ported from the app's `useSendFlow`.
 * The pane is the send page: one button follows the job's send, pink when the
 * next move is yours, and what a stopped send asks is answered in the pane.
 * Greenhouse and Ashby only; `state` is null when sends don't apply, so the
 * page keeps its own button.
 */
export function useSendFlow(job: { id: string; source_type?: string | null }, { enabled, applied, closed, company, applyMyself, reveal, revealSent }: {
  /** The account has auto-apply. */
  enabled: boolean;
  applied: boolean;
  closed: boolean;
  company: string;
  applyMyself: () => void;
  /** Brings the questions the send asks into view. */
  reveal: () => void;
  /** Brings "What it sent" into view. */
  revealSent: () => void;
}) {
  const queryClient = useQueryClient();
  const sendable = enabled && sendableJob(job, { applied, closed });
  const sends = useApplySends(enabled && SENDABLE_ATS.has(job.source_type ?? ""));
  const send = sendable ? followedSend(sends.data, job.id) : null;
  // The newest send whether or not the job can be sent now: one that went out
  // marks the job applied, and its page ("What it sent") still follows it.
  const latest = enabled ? followedSend(sends.data, job.id) : null;
  const gettingCode = useGettingCode(sends.data, sendable);
  const { begin, starting } = useBeginSend(sendable);
  const answer = useAnswerSend();
  const code = useSendCode();
  const stopSend = useStopSend();
  // Where Greenhouse sent its code: read only while a send waits for one.
  const email = useResumeProfile(sendable && send?.status === "code_needed").data?.data?.contact?.email ?? null;

  // A send that went out makes the job applied on the server; the pane and
  // Tracker hear about it now rather than on their next refresh.
  const lastStatus = useRef(send?.status);
  const status = send?.status;
  useEffect(() => {
    if (status !== lastStatus.current && (status === "submitted" || status === "unconfirmed")) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.personal.job(job.id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.personal.applicationsRoot });
    }
    lastStatus.current = status;
  }, [status, job.id, queryClient]);

  const go = (dryRun: boolean) => void begin(job.id, company, dryRun);
  // Sending after Check first: the answers were already read, so the run
  // that opens and fills the form again shows as sending from the start,
  // not as "opening the form" a second time (owner, 2026-12-05).
  const [afterCheck, setAfterCheck] = useState(false);
  const sendNow = () => { setAfterCheck(true); go(false); };
  const raw: ApplyState | null = sendable
    ? starting ? { kind: "opening" }
      : sendButtonState(send, company, Date.now(), Boolean(send && gettingCode.has(send.id))) ?? { kind: "applyForMe" }
    : null;
  const state: ApplyState | null = afterCheck && raw && (raw.kind === "opening" || raw.kind === "applying")
    ? { kind: "sending", company } : raw;
  useEffect(() => {
    if (afterCheck && raw && raw.kind !== "opening" && raw.kind !== "applying" && raw.kind !== "sending" && raw.kind !== "checked") setAfterCheck(false);
  }, [afterCheck, raw]);
  // The send has gone out, though the job may not say applied yet: the stub
  // tears as soon as it does.
  const wentOut = send !== null && !send.dry_run && (send.status === "submitted" || send.status === "unconfirmed");

  const onPress = (): (() => void) | undefined => {
    if (!state) return undefined;
    switch (state.kind) {
      case "applyForMe": return () => go(false);
      // Check first stopped short of Submit: what it filled is in the pane,
      // to read before anything goes out.
      case "checked": case "sent": return revealSent;
      case "needsYou": case "code": return reveal;
      case "finishOnPhone": return applyMyself;
      case "didntSend": return () => go(send?.dry_run ?? false);
      default: return undefined;
    }
  };

  // Stop, from the pane's menu or the questions: nothing is sent, and the job
  // is back to Apply for me.
  const stop = sendable && stoppable(send) ? () => stopSend.mutate(send!.id, {
    onSuccess: () => toast.show("Stopped. Nothing was sent"),
    onError: (error) => toast.error(error instanceof ApiError && error.code === "already_sending"
      ? `It's already sending to ${company}` : "Couldn't stop it. Try again."),
  }) : undefined;

  // The questions the pane shows: a stopped send that waits on the person.
  const asking = send && state?.kind === "needsYou" && send.status === "needs_you" && sheetCanAsk(send)
    ? { kind: "needs" as const, send, needs: askedNeeds(send) } : null;
  const coding = send && state?.kind === "code" && send.status === "code_needed"
    ? { kind: "code" as const, send, email } : null;

  return {
    /** The button for the send, or null to keep the pane's own. */
    state,
    onPress: onPress(),
    /** Check first, in Apply for me's caret. */
    onCheckFirst: state?.kind === "applyForMe" ? () => go(true) : undefined,
    /** Stops the send, while it's filling or waiting on you. */
    stop,
    wentOut,
    /** The job's newest send, for "What it sent". */
    latest,
    /** A real send now, from what Check first filled. */
    sendNow,
    starting,
    /** What the pane asks of the person right now, if anything. */
    ask: asking ?? coding,
    answering: answer.isPending,
    answer: (sendId: string, answers: Record<string, string | string[]>) => answer.mutate({ sendId, answers }, {
      onError: () => toast.error("Couldn't send your answers. Try again."),
    }),
    codePending: code.isPending || (code.isSuccess && send?.status === "code_needed"),
    codeFailed: code.isError,
    sendCode: (sendId: string, value: string) => code.mutate({ sendId, code: value }),
  };
}

export type SendAsk = NonNullable<ReturnType<typeof useSendFlow>["ask"]>;
