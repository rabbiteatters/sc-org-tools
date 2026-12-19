import type { AuthConfig } from "./config";

const TIMEOUT_MS = 10_000;

function apiBase(): string {
  return (process.env.DISCORD_API_BASE?.trim() || "https://discord.com/api/v10").replace(
    /\/+$/,
    "",
  );
}

function authorizeBase(): string {
  return process.env.DISCORD_AUTHORIZE_URL?.trim() || "https://discord.com/oauth2/authorize";
}

export type DiscordUser = {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
};

export type GuildMember = { roles: string[]; nick: string | null };

export class DiscordError extends Error {
  constructor(
    readonly code: "exchange_failed" | "profile_failed" | "guild_failed",
    message: string,
  ) {
    super(message);
  }
}

export function scopesFor(config: AuthConfig): string {
  return config.guildId ? "identify guilds.members.read" : "identify";
}

export function buildAuthorizeUrl(config: AuthConfig, state: string): string {
  const url = new URL(authorizeBase());
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopesFor(config));
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "none");
  return url.toString();
}

async function discordFetch(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${apiBase()}${path}`, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export async function exchangeCode(config: AuthConfig, code: string): Promise<string> {
  let response: Response;
  try {
    response = await discordFetch("/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
      }),
    });
  } catch {
    throw new DiscordError("exchange_failed", "Could not reach Discord.");
  }
  if (!response.ok) {
    throw new DiscordError("exchange_failed", "Discord rejected the login code.");
  }
  const body = (await response.json().catch(() => null)) as { access_token?: string } | null;
  if (!body?.access_token) {
    throw new DiscordError("exchange_failed", "Discord returned no access token.");
  }
  return body.access_token;
}

export async function fetchDiscordUser(token: string): Promise<DiscordUser> {
  let response: Response;
  try {
    response = await discordFetch("/users/@me", {
      headers: { authorization: `Bearer ${token}` },
    });
  } catch {
    throw new DiscordError("profile_failed", "Could not reach Discord.");
  }
  const body = (await response.json().catch(() => null)) as {
    id?: string;
    username?: string;
    global_name?: string | null;
    avatar?: string | null;
  } | null;
  if (!response.ok || !body?.id || !body.username) {
    throw new DiscordError("profile_failed", "Could not read your Discord profile.");
  }
  return {
    id: String(body.id),
    username: body.username,
    globalName: body.global_name ?? null,
    avatar: body.avatar ?? null,
  };
}

/** Null when the user is not in the guild. Needs the guilds.members.read scope. */
export async function fetchGuildMember(
  token: string,
  guildId: string,
): Promise<GuildMember | null> {
  let response: Response;
  try {
    response = await discordFetch(
      `/users/@me/guilds/${encodeURIComponent(guildId)}/member`,
      { headers: { authorization: `Bearer ${token}` } },
    );
  } catch {
    throw new DiscordError("guild_failed", "Could not reach Discord.");
  }
  if (response.status === 404 || response.status === 403) return null;
  const body = (await response.json().catch(() => null)) as {
    roles?: unknown;
    nick?: string | null;
  } | null;
  if (!response.ok || !body) {
    throw new DiscordError("guild_failed", "Could not check your server membership.");
  }
  const roles = Array.isArray(body.roles)
    ? body.roles.filter((role): role is string => typeof role === "string")
    : [];
  return { roles, nick: body.nick ?? null };
}

export function avatarUrl(discordId: string, avatar: string | null): string | null {
  return avatar
    ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(discordId)}/${encodeURIComponent(avatar)}.png?size=64`
    : null;
}
