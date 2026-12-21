/** Client-safe profile picture source and profile visibility. */

export type AvatarSource = "rsi" | "discord";

/** private: owner only. org: people who share a public RSI organisation. public: anyone with the link. */
export type ProfileVisibility = "private" | "org" | "public";

export const PROFILE_VISIBILITY_OPTIONS: {
  value: ProfileVisibility;
  label: string;
  hint: string;
}[] = [
  { value: "private", label: "Private", hint: "Only you can open this profile." },
  {
    value: "org",
    label: "Org / friends",
    hint: "People who share a public RSI organisation with you.",
  },
  { value: "public", label: "Public", hint: "Anyone with the link can open this profile." },
];

export function normalizeAvatarSource(raw: unknown): AvatarSource {
  return raw === "discord" ? "discord" : "rsi";
}

export function normalizeProfileVisibility(raw: unknown): ProfileVisibility {
  if (raw === "org" || raw === "public") return raw;
  return "private";
}

export function nextAvatarSource(current: AvatarSource): AvatarSource {
  return current === "rsi" ? "discord" : "rsi";
}

export function avatarSourceLabel(source: AvatarSource): string {
  return source === "discord" ? "Discord" : "RSI";
}

/** Picture URL for the chosen source. Unverified handles fall back to Discord. */
export function profilePictureSrc(account: {
  avatarSource?: AvatarSource | null;
  avatarUrl: string | null;
  rsiAvatarUrl?: string | null;
  handleVerified: boolean;
  rsiHandle: string | null;
}): string | null {
  const source = normalizeAvatarSource(account.avatarSource);
  if (source === "discord") return account.avatarUrl;
  if (account.handleVerified && account.rsiHandle) return account.rsiAvatarUrl ?? null;
  return account.avatarUrl;
}

export function profilePath(handle: string): string {
  return `/profile/${encodeURIComponent(handle.trim())}`;
}
