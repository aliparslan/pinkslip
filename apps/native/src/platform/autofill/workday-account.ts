import type { ApiClient } from "@pinkslip/core/api";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import type { SavedWorkdayAccount, WorkdayAccounts } from "./auto-apply-loop";
import { makePassword } from "./workday";

/** One Keychain entry per Workday site, never sent to Pinkslip's server. */
const key = (host: string) => `workday-account.${host.replace(/[^a-z0-9.-]/gi, "_")}`;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/** Hands-free Workday accounts: the resume's email, a password made on the
 * phone and kept in its Keychain, and the verification link forwarded mail
 * brings. */
export function workdayAccounts(api: Pick<ApiClient, "apply" | "profile">): WorkdayAccounts {
  return {
    email: async () => {
      const profile = await api.profile.get().catch(() => null);
      const email = profile?.data.contact.email.trim().toLowerCase() ?? "";
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
    },
    newPassword: () => makePassword(Crypto.getRandomBytes(96)),
    get: async (host) => {
      const raw = await SecureStore.getItemAsync(key(host), options).catch(() => null);
      if (!raw) return null;
      try { return JSON.parse(raw) as SavedWorkdayAccount; } catch { return null; }
    },
    save: (host, account) => SecureStore.setItemAsync(key(host), JSON.stringify(account), options),
    verifyLink: async (host) => (await api.apply.workdayVerify(host)).link,
  };
}
