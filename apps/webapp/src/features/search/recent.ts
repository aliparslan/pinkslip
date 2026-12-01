const KEY = "pinkslip-recent-searches";
const LIMIT = 8;

/** The searches the person ran, newest first. Kept in this browser only;
 * a blocked or full store just means there's no history. */
export function recentSearches(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string").slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

function write(items: string[]): string[] {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* history is a convenience */ }
  return items;
}

export function addRecentSearch(text: string): string[] {
  const query = text.trim();
  if (!query) return recentSearches();
  const others = recentSearches().filter((item) => item.toLowerCase() !== query.toLowerCase());
  return write([query, ...others].slice(0, LIMIT));
}

export function removeRecentSearch(text: string): string[] {
  return write(recentSearches().filter((item) => item !== text));
}
