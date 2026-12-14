const AUTH_ERRORS: Record<string, string> = {
  not_configured: "Discord login is not configured on this server.",
  bad_state: "The login session expired or did not match. Try signing in again.",
  denied: "Discord login was cancelled.",
  not_in_guild: "Your Discord account is not a member of the org's Discord server.",
  exchange_failed: "Discord rejected the login. Try again.",
  profile_failed: "Could not read your Discord profile. Try again.",
  guild_failed: "Could not check your Discord server membership. Try again.",
  rate_limited: "Too many logins right now. Try again in a minute.",
  failed: "Login failed. Try again.",
};

export function authErrorMessage(code: string | undefined): string | null {
  return code ? (AUTH_ERRORS[code] ?? AUTH_ERRORS.failed) : null;
}
