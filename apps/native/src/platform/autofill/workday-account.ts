import type { ApiClient } from "@pinkslip/core/api";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { Alert } from "react-native";
import type { SavedWorkdayAccount, WorkdayAccounts } from "./auto-apply-loop";
import { makePassword } from "./workday";

/** One Keychain entry per Workday site, never sent to Pinkslip's server. */
const key = (host: string) => `workday-account.${host.replace(/[^a-z0-9.-]/gi, "_")}`;
/** The sites with an entry: the Keychain can't list its own. */
const INDEX = "workday-accounts";
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export type WorkdaySignIn = SavedWorkdayAccount & { host: string };

async function hosts(): Promise<string[]> {
  const raw = await SecureStore.getItemAsync(INDEX, options).catch(() => null);
  try { return raw ? (JSON.parse(raw) as string[]) : []; } catch { return []; }
}

async function index(host: string, present: boolean) {
  const known = await hosts();
  if (known.includes(host) === present) return;
  await SecureStore.setItemAsync(INDEX, JSON.stringify(present ? [...known, host] : known.filter((one) => one !== host)), options);
}

async function read(host: string): Promise<SavedWorkdayAccount | null> {
  const raw = await SecureStore.getItemAsync(key(host), options).catch(() => null);
  if (!raw) return null;
  try { return JSON.parse(raw) as SavedWorkdayAccount; } catch { return null; }
}

/** The Workday sign-ins on this phone, newest first. One Workday took is
 * listed; a password still being offered to Create Account isn't. */
export async function workdaySignIns(): Promise<WorkdaySignIn[]> {
  const found = await Promise.all((await hosts()).map(async (host) => {
    const account = await read(host);
    return account && (account.created || account.theirs) ? { ...account, host } : null;
  }));
  return found.filter((one): one is WorkdaySignIn => one !== null).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Forgets a site's sign-in on this phone. The Workday account stays. */
export async function forgetWorkdaySignIn(host: string) {
  await SecureStore.deleteItemAsync(key(host), options);
  await index(host, false);
}

/** Keeps the password they typed in You for a site, so Pinkslip signs them
 * in with it next time. */
export async function keepWorkdayPassword(host: string, password: string) {
  const account = await read(host);
  if (!account) throw new Error("No sign-in for this site");
  const { declined: _declined, ...rest } = account;
  await SecureStore.setItemAsync(key(host), JSON.stringify({ ...rest, password, theirs: !account.created || account.theirs }), options);
}

/** Hands-free Workday accounts: the resume's email, a password made on the
 * phone and kept in its Keychain, and the verification link forwarded mail
 * brings. A password they type themselves is kept only once they say so. */
export function workdayAccounts(api: Pick<ApiClient, "apply" | "profile">): WorkdayAccounts {
  return {
    email: async () => {
      const profile = await api.profile.get().catch(() => null);
      const email = profile?.data.contact.email.trim().toLowerCase() ?? "";
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
    },
    newPassword: () => makePassword(Crypto.getRandomBytes(96)),
    get: async (host) => {
      const account = await read(host);
      // Kept before the index was: listed from its next use.
      if (account) await index(host, true).catch(() => undefined);
      return account;
    },
    save: async (host, account) => {
      await SecureStore.setItemAsync(key(host), JSON.stringify(account), options);
      await index(host, true);
    },
    verifyLink: async (host) => (await api.apply.workdayVerify(host)).link,
    offerSave: (company) => new Promise((resolve) => {
      // Keep, Not now, Don't ask again, in that order: Not now asks again
      // the next time they sign in by hand here (owner, 2026-12-08).
      Alert.alert(`Keep your ${company} password?`, "Pinkslip signs you in next time. It stays on this iPhone.", [
        { text: "Keep", isPreferred: true, onPress: () => resolve("keep") },
        { text: "Not now", onPress: () => resolve("later") },
        { text: "Don't ask again", onPress: () => resolve("never") },
      ], { cancelable: false });
    }),
  };
}
