/** Resolve ladder standing label for a raw reputation value. */
export function standingForValue(
  standings: { displayName: string; minReputation: number }[],
  value: number,
): string | null {
  if (!standings.length) return null;
  const ordered = [...standings].sort(
    (a, b) => a.minReputation - b.minReputation,
  );
  let label: string | null = null;
  for (const standing of ordered) {
    if (value >= standing.minReputation) {
      label = standing.displayName;
    }
  }
  return label;
}
