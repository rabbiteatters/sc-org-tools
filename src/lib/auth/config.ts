export type AuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  sessionSecret: string;
  guildId: string | null;
  /** Public origin of this app, taken from the redirect URI. */
  origin: string;
  secureCookies: boolean;
};

const REQUIRED = [
  "DISCORD_CLIENT_ID",
  "DISCORD_CLIENT_SECRET",
  "DISCORD_REDIRECT_URI",
  "SESSION_SECRET",
] as const;

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

/** Names of required variables that are not set. Empty when login is on. */
export function missingAuthEnv(): string[] {
  const missing: string[] = REQUIRED.filter((name) => env(name) === "");
  if (env("SESSION_SECRET") !== "" && env("SESSION_SECRET").length < 32) {
    missing.push("SESSION_SECRET (needs at least 32 characters)");
  }
  const redirect = env("DISCORD_REDIRECT_URI");
  if (redirect !== "") {
    try {
      new URL(redirect);
    } catch {
      missing.push("DISCORD_REDIRECT_URI (not a valid URL)");
    }
  }
  return missing;
}

/** Discord login is optional: without the env vars the app stays open as before. */
export function authConfig(): AuthConfig | null {
  if (missingAuthEnv().length > 0) return null;
  const redirect = new URL(env("DISCORD_REDIRECT_URI"));
  return {
    clientId: env("DISCORD_CLIENT_ID"),
    clientSecret: env("DISCORD_CLIENT_SECRET"),
    redirectUri: redirect.toString(),
    sessionSecret: env("SESSION_SECRET"),
    guildId: env("DISCORD_GUILD_ID") || null,
    origin: redirect.origin,
    secureCookies: redirect.protocol === "https:",
  };
}

export function authEnabled(): boolean {
  return authConfig() !== null;
}

/** Hours a successful org check is trusted before it must be repeated. */
export function orgCheckMaxAgeHours(): number {
  const hours = Number(env("ORG_CHECK_MAX_AGE_HOURS"));
  return Number.isFinite(hours) && hours > 0 ? hours : 168;
}
