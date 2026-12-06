import { ApiError, SEND_IN_PROGRESS, type ApplySend } from "@pinkslip/core/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "./keys";
import { useApi } from "./provider";
import { useSession } from "./session";

/** While a send is going it's asked about every few seconds. */
const POLL_MS = 3_000;

/** Auto-apply's sends, newest first, with how each went. Only asked for when
 * the account can send: the API answers 404 otherwise (live check,
 * 2026-12-03: accounts with Apply for me but not sending asked anyway). */
export function useApplySends(enabled = true) {
  const api = useApi();
  const canSend = Boolean(useSession().data?.me?.features?.auto_apply_send_enabled);
  return useQuery({
    queryKey: queryKeys.personal.sends(),
    queryFn: async () => (await api.apply.sends()).sends,
    enabled: enabled && canSend,
    refetchInterval: (query) => (query.state.data?.some((send) => SEND_IN_PROGRESS.has(send.status)) ? POLL_MS : false),
  });
}

/** One send, followed until it ends. */
export function useApplySend(sendId: string, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.personal.send(sendId),
    queryFn: () => api.apply.send(sendId),
    enabled,
    refetchInterval: (query) => (query.state.data && SEND_IN_PROGRESS.has(query.state.data.status) ? POLL_MS : false),
  });
}

/** A send the server just started or changed goes into the list at once, as
 * the newest, so the job page's button follows it straight away rather than
 * falling back to Apply until the next refetch (owner, 2026-11-08: the
 * progress bar went pink, then back). */
function useRememberSend() {
  const queryClient = useQueryClient();
  return (send: ApplySend | null) => {
    if (send) {
      queryClient.setQueryData(queryKeys.personal.send(send.id), send);
      queryClient.setQueryData<ApplySend[]>(queryKeys.personal.sends(), (sends) =>
        sends ? [send, ...sends.filter((entry) => entry.id !== send.id)] : sends);
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.personal.sends() });
  };
}

/** Pinkslip applies to a job; a dry run stops before Submit. */
export function useStartSend() {
  const api = useApi();
  const remember = useRememberSend();
  return useMutation({
    mutationFn: ({ jobId, dryRun = false }: { jobId: string; dryRun?: boolean }) => api.apply.startSend(jobId, dryRun),
    onSuccess: remember,
  });
}

/** Answers what a send stopped on and starts it again; the answers are kept
 * for every later form. */
export function useAnswerSend() {
  const api = useApi();
  const queryClient = useQueryClient();
  const remember = useRememberSend();
  return useMutation({
    mutationFn: ({ sendId, answers, resend = true }: { sendId: string; answers: Record<string, string | string[]>; resend?: boolean }) =>
      api.apply.answerSend(sendId, answers, resend),
    onSuccess: ({ send }) => {
      remember(send);
      void queryClient.invalidateQueries({ queryKey: queryKeys.personal.answers() });
    },
  });
}

/** Sends that stopped on questions (Paper "Stopped sends · Nov 4"): each
 * question once, with the answers kept so far. */
export function useWaitingSends(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.personal.waiting(),
    queryFn: async () => (await api.apply.waitingSends()).waiting,
    enabled,
  });
}

/** After the waiting sends change, Today's row and the sends follow. */
function useWaitingChanged() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.personal.today() });
    void queryClient.invalidateQueries({ queryKey: queryKeys.personal.sends() });
  };
}

/** Keeps answers as they're given, so closing the sheet loses nothing. */
export function useKeepWaitingAnswers() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answers: Record<string, string | string[]>) => api.apply.keepWaitingAnswers(answers),
    onSuccess: ({ waiting }) => {
      queryClient.setQueryData(queryKeys.personal.waiting(), waiting);
      void queryClient.invalidateQueries({ queryKey: queryKeys.personal.today() });
    },
  });
}

/** Send all: every waiting send starts again. */
export function useSendWaiting() {
  const api = useApi();
  const queryClient = useQueryClient();
  const changed = useWaitingChanged();
  return useMutation({
    mutationFn: () => api.apply.sendWaiting(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.personal.waiting(), null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.personal.answers() });
      changed();
    },
  });
}

/** Don't send: everything waiting is dropped. */
export function useDropWaiting() {
  const api = useApi();
  const queryClient = useQueryClient();
  const changed = useWaitingChanged();
  return useMutation({
    mutationFn: () => api.apply.dropWaiting(),
    onSuccess: () => {
      queryClient.setQueryData(queryKeys.personal.waiting(), null);
      changed();
    },
  });
}

/** Stops a send that's filling or waiting on the person (owner, 2026-11-08). */
export function useStopSend() {
  const api = useApi();
  const remember = useRememberSend();
  const changed = useWaitingChanged();
  return useMutation({
    mutationFn: (sendId: string) => api.apply.stopSend(sendId),
    onSuccess: (send) => {
      remember(send);
      changed();
    },
  });
}

/** The code Greenhouse emailed, when forwarding didn't bring it. */
export function useSendCode() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ sendId, code }: { sendId: string; code: string }) => api.apply.sendCode(sendId, code),
    onSuccess: (_, { sendId }) => void queryClient.invalidateQueries({ queryKey: queryKeys.personal.send(sendId) }),
  });
}

function fetchSendResume(api: ReturnType<typeof useApi>) {
  return api.apply.sendResume().catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
}

/** The resume sends upload; null until there is one. */
export function useSendResume(enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.personal.sendResume(),
    queryFn: () => fetchSendResume(api),
    enabled,
  });
}

/**
 * Keeps the server's copy of the resume in step with the person's own PDF.
 * A send uploads the PDF only when the server has none, so without this a
 * newer import would never reach sends. `replace` uploads a newly imported
 * PDF when the server holds an older one (with none, the next send uploads
 * it); `clear` removes the server's copy with the resume. Both do nothing
 * for an account without sends, and throw when the server can't be reached.
 */
export function useSyncSendResume() {
  const api = useApi();
  const queryClient = useQueryClient();
  const enabled = Boolean(useSession().data?.me?.features?.auto_apply_send_enabled);
  const key = queryKeys.personal.sendResume();
  return {
    replace: async (pdf: Blob | ArrayBuffer, name: string): Promise<void> => {
      if (!enabled) return;
      const current = await queryClient.fetchQuery({ queryKey: key, queryFn: () => fetchSendResume(api) });
      if (!current) return;
      queryClient.setQueryData(key, await api.apply.uploadSendResume(pdf, name));
    },
    clear: async (): Promise<void> => {
      if (!enabled) return;
      await api.apply.deleteSendResume();
      queryClient.setQueryData(key, null);
    },
  };
}

export function useUploadSendResume() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ pdf, name }: { pdf: Blob | ArrayBuffer; name: string }) => api.apply.uploadSendResume(pdf, name),
    onSuccess: (info) => queryClient.setQueryData(queryKeys.personal.sendResume(), info),
  });
}
