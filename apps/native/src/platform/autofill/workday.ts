const WORKDAY = /^https:\/\/[^/?#]+\.myworkdayjobs\.com\//;

export const isWorkdayUrl = (url: string) => WORKDAY.test(url);

const SIGN_IN = /^https:\/\/(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|([a-z]+\.)?linkedin\.com)(\/|$)/;

/** A sign-in provider's own page, which a form's "Sign in with" button can
 * lead to. Nothing on it is an application question. */
export const isSignInProvider = (url: string) => SIGN_IN.test(url);

/** Workday's posting only links to a page of choices, then a sign-in.
 * `<posting>/apply/applyManually` goes straight to the sign-in. Written as a
 * string match because Hermes' URL can't be counted on. */
export function assistedStartUrl(url: string): string {
  const posting = url.match(/^(https:\/\/[^/?#]+\.myworkdayjobs\.com(?:\/[^?#]*)?\/job\/[^?#]*?)\/*([?#].*)?$/);
  // Only after /job/: eBay's whole careers site is named "apply".
  if (!posting || /\/apply(\/|$)/.test(posting[1].split("/job/").slice(1).join("/job/"))) return url;
  return `${posting[1]}/apply/applyManually${posting[2] ?? ""}`;
}

const PASSWORD_SETS = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!@#$%*-_=+?"];
const PASSWORD_LENGTH = 20;

/** A password for a Workday account Pinkslip makes: 20 characters with an
 * upper, a lower, a digit and a special one, as every Workday site asks.
 * `bytes` is fresh randomness, at least 64 of them. */
export function makePassword(bytes: Uint8Array): string {
  const all = PASSWORD_SETS.join("");
  let at = 0;
  // Unbiased: a byte past the last whole multiple of the set's size is skipped.
  const pick = (set: string) => {
    const limit = 256 - (256 % set.length);
    while (at < bytes.length) {
      const byte = bytes[at++]!;
      if (byte < limit) return set[byte % set.length]!;
    }
    throw new Error("Not enough randomness for a password");
  };
  const chars = [...PASSWORD_SETS.map(pick), ...Array.from({ length: PASSWORD_LENGTH - PASSWORD_SETS.length }, () => pick(all))];
  // The four guaranteed ones go to random places.
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const other = bytes.length > at ? bytes[at++]! % (index + 1) : 0;
    [chars[index], chars[other]] = [chars[other]!, chars[index]!];
  }
  return chars.join("");
}

/** The Workday site an application is on: one account per site. */
export function workdayHost(url: string): string | null {
  return url.match(/^https:\/\/([^/?#]+\.myworkdayjobs\.com)(?:[/?#]|$)/i)?.[1]?.toLowerCase() ?? null;
}
