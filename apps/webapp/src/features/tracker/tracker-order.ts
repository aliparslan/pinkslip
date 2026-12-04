/** The Tracker's rows as last shown (its filter and sort), so an application
 * opened from it can step to the one above or below with K and J and the
 * toolbar's arrows, as a job steps through the list beside it. Kept in
 * memory: a fresh load opens the application with no neighbours. */
let shown: readonly string[] = [];

export function rememberTrackerOrder(ids: readonly string[]) {
  shown = ids;
}

export function trackerNeighbours(id: string): { previous?: string; next?: string } {
  const index = shown.indexOf(id);
  return index < 0 ? {} : { previous: shown[index - 1], next: shown[index + 1] };
}
