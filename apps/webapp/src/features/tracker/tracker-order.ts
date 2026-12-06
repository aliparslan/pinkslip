let shown: readonly string[] = [];

export function rememberTrackerOrder(ids: readonly string[]) {
  shown = ids;
}

export function trackerNeighbours(id: string): { previous?: string; next?: string } {
  const index = shown.indexOf(id);
  return index < 0 ? {} : { previous: shown[index - 1], next: shown[index + 1] };
}
