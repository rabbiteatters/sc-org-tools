/** Discord user id with full app admin (bypasses org rank / membership gates). */
export const APP_OWNER_DISCORD_ID = "211511588409049088";

export function isAppOwner(discordId: string | null | undefined): boolean {
  if (discordId == null || discordId === "") return false;
  return String(discordId) === APP_OWNER_DISCORD_ID;
}
