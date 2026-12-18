/** Preset access windows offered in the create-invite UI (seconds). */
export const BETA_ACCESS_DURATION_PRESETS = [
  { value: "", label: "No expiry (permanent)" },
  { value: "86400", label: "1 day" },
  { value: "604800", label: "7 days" },
  { value: "2592000", label: "30 days" },
  { value: "7776000", label: "90 days" },
] as const;

/** Human-readable duration for owner UI (e.g. "7 days"). */
export function formatAccessDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "permanent";
  if (seconds < 60) return `${seconds}s`;
  if (seconds % 86400 === 0) {
    const days = seconds / 86400;
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  if (seconds % 3600 === 0) {
    const hours = seconds / 3600;
    return `${hours} hour${hours === 1 ? "" : "s"}`;
  }
  const mins = Math.round(seconds / 60);
  return `${mins} minute${mins === 1 ? "" : "s"}`;
}
