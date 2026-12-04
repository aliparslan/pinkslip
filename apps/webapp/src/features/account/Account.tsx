import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError } from "@pinkslip/core/api";
import { useDeleteAccount, useSession, useSignOut, useStartEmailCode, useUpdateName, useVerifyEmailCode } from "@pinkslip/data";
import { AlertDialog, Badge, SaveStatus, toast } from "../../kit";
import { Button, SettingsGroup, SettingsPage, SettingsRow, TextField } from "../../ui";
import { useAutosave } from "../settings/useAutosave";
import { clearResumeFile } from "../resume/resume-file";
import { AppleMark } from "./AppleMark";
import styles from "./Account.module.css";

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const providerLabel = { apple: "Apple", email: "email", google: "Google" } as const;

/** `AccountSection.svelte` plus the display name: who you are, email sign-in
 * for guests, and log out / delete / start over. Apple redirects through Hono
 * when the website's Services ID and server credentials are configured. */
export function Account() {
  const navigate = useNavigate();
  const { data: session } = useSession();
  const signedIn = session?.state === "authenticated";
  const hasSession = signedIn || session?.state === "guest";
  const account = session?.me?.account;
  const { apple } = useSearch({ strict: false }) as { apple?: string };
  const handledApple = useRef<string | undefined>(undefined);
  const [confirm, setConfirm] = useState<"logout" | "restart" | "delete" | null>(null);
  const signOut = useSignOut();
  const deleteAccount = useDeleteAccount();

  useEffect(() => {
    if (!apple || handledApple.current === apple) return;
    handledApple.current = apple;
    if (apple === "success") toast.success("Signed in with Apple");
    else if (apple === "error") toast.error("Apple sign-in didn't finish. Try again.");
    else if (apple === "unavailable") toast.error("Apple sign-in is temporarily unavailable. Use email or try again later.");
    void navigate({ to: ".", search: (previous) => ({ ...previous, apple: undefined }), replace: true });
  }, [apple, navigate]);

  return <SettingsPage title="Account">
    {signedIn ? <>
      <NameCard initial={session?.me?.user?.name ?? ""} />
      <SettingsGroup>
        <SettingsRow label="Signed in"
          detail={`${account?.email ?? "Your account is active"}${account?.provider ? ` · ${providerLabel[account.provider]}` : ""}`}>
          <Badge>Synced</Badge>
        </SettingsRow>
        <SettingsRow label="Log out" tone="plain" onClick={() => setConfirm("logout")} />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow label="Delete account" tone="danger" onClick={() => setConfirm("delete")} />
      </SettingsGroup>
    </> : <>
      <EmailSignIn appleEnabled={session?.me?.features?.web_apple_sign_in_enabled ?? false} />
      {/* A guest's own name and a fresh start, under the way in. */}
      {hasSession && <NameCard initial={session?.me?.user?.name ?? ""}>
        <SettingsRow label="Start over" tone="plain" onClick={() => setConfirm("restart")} />
      </NameCard>}
    </>}

    <AlertDialog
      open={confirm === "logout" || confirm === "restart"}
      onOpenChange={(open) => { if (!open) setConfirm(null); }}
      title={confirm === "restart" ? "Start over?" : "Log out?"}
      description={confirm === "restart"
        ? "This starts a fresh guest profile. Your current saved jobs and preferences won't come with you."
        : "You'll be signed out on this device. Your account stays saved."}
      confirmLabel={confirm === "restart" ? "Start over" : "Log out"}
      tone={confirm === "restart" ? "danger" : "primary"}
      pending={signOut.isPending}
      onConfirm={() => signOut.mutate(undefined, {
        onSuccess: () => {
          // The imported PDF on this device belongs to the person leaving.
          void clearResumeFile();
          const restarting = confirm === "restart";
          setConfirm(null);
          toast.success(restarting ? "Started over" : "Signed out");
          void navigate({ to: restarting ? "/welcome" : "/jobs" });
        },
        onError: () => toast.error("Couldn't sign out. Try again."),
      })}
    />
    <AlertDialog
      open={confirm === "delete"}
      onOpenChange={(open) => { if (!open) setConfirm(null); }}
      title="Delete your account?"
      description="This permanently deletes your account, saved jobs, applications and resume. It can't be undone."
      confirmLabel="Delete account"
      tone="danger"
      pending={deleteAccount.isPending}
      onConfirm={() => deleteAccount.mutate(undefined, {
        onSuccess: (response) => {
          void clearResumeFile();
          setConfirm(null);
          toast.success(response.apple_revoke_required
            ? "Account deleted. Remove Pinkslip under Sign in with Apple in your Apple ID settings to finish."
            : "Account deleted. You can keep browsing as a guest.", { duration: 8000 });
        },
        onError: () => toast.error("Couldn't delete your account. Try again."),
      })}
    />
  </SettingsPage>;
}

function NameCard({ initial, children }: { initial: string; children?: ReactNode }) {
  const [name, setName] = useState(initial);
  const updateName = useUpdateName();
  const trimmed = name.trim();
  const autosave = useAutosave({
    value: trimmed,
    ready: true,
    save: (next) => (next ? updateName.mutateAsync(next) : Promise.resolve()),
  });
  return <SettingsGroup>
    <SettingsRow label="Name" layout="field">
      <TextField aria-label="Name" look="compact" autoComplete="name" placeholder="Your name" value={name} maxLength={80} onChange={setName} />
      <SaveStatus phase={autosave.phase} onRetry={autosave.retry} />
    </SettingsRow>
    {children}
  </SettingsGroup>;
}

/** One way in for a guest: Apple, or an emailed code, stacked in one card. */
function EmailSignIn({ appleEnabled }: { appleEnabled: boolean }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  // A local server with no email service hands the code back instead.
  const [local, setLocal] = useState(false);
  const start = useStartEmailCode();
  const verify = useVerifyEmailCode();

  const send = (address: string) => start.mutate(address, {
    onSuccess: (result) => { setSentTo(address); setCode(result.local_code ?? ""); setLocal(Boolean(result.local_code)); setError(null); },
    onError: () => setError("Couldn't send the code. Try again."),
  });

  const submitEmail = () => {
    const value = email.trim();
    if (!looksLikeEmail(value)) {
      setError(value ? "Enter a valid email address." : "Enter your email address.");
      return;
    }
    setError(null);
    send(value);
  };
  const submitCode = () => {
    const value = code.trim();
    if (!/^\d{6}$/.test(value)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setError(null);
    verify.mutate({ email: sentTo ?? "", code: value }, {
      onError: (failure) => setError(failure instanceof ApiError && failure.status < 500 ? failure.message : "Couldn't sign in. Try again."),
    });
  };

  const codeNote = local ? "Local server: no email sent, the code is filled in." : `Code sent to ${sentTo}.`;
  return <SettingsGroup>
    <div className={styles.signIn}>
      <div className={styles.intro}>
        <h2 className={styles.title}>Browsing as a guest</h2>
        <p className={styles.lede}>Sign in to keep your jobs and preferences on every device.</p>
      </div>
      {appleEnabled && sentTo === null && <>
        <form method="post" action="/api/v2/auth/apple/web/start">
          <Button type="submit" size="small" icon={AppleMark} fullWidth>Sign in with Apple</Button>
        </form>
        <p className={styles.or} aria-hidden>or</p>
      </>}
      {sentTo === null
        ? <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); submitEmail(); }}>
          <span className={styles.label} aria-hidden>Email</span>
          <TextField aria-label="Email" look="compact" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com"
            value={email} invalid={Boolean(error)} onChange={(value) => { setEmail(value); setError(null); }} />
          {error && <p className={styles.error} role="alert">{error}</p>}
          <Button type="submit" variant="primary" size="small" fullWidth disabled={start.isPending}>{start.isPending ? "Sending…" : "Send code"}</Button>
        </form>
        : <form className={styles.form} noValidate onSubmit={(event) => { event.preventDefault(); submitCode(); }}>
          <span className={styles.label} aria-hidden>Code</span>
          <TextField aria-label="Code" look="compact" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6 digits"
            value={code} invalid={Boolean(error)} autoFocus={!local} onChange={(value) => { setCode(value); setError(null); }} />
          {error ? <p className={styles.error} role="alert">{error}</p> : <p className={styles.hint}>{codeNote}</p>}
          <Button type="submit" variant="primary" size="small" fullWidth disabled={verify.isPending}>{verify.isPending ? "Signing in…" : "Sign in"}</Button>
          <div className={styles.links}>
            <Button size="small" variant="plain" disabled={start.isPending} onClick={() => send(sentTo)}>Resend code</Button>
            <Button size="small" variant="plain" onClick={() => { setSentTo(null); setCode(""); setError(null); }}>Use another email</Button>
          </div>
        </form>}
    </div>
  </SettingsGroup>;
}
