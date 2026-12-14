import { cookies } from "next/headers";
import { authConfig } from "./config";
import {
  createSessionToken,
  readSessionToken,
  SESSION_MAX_AGE_SECONDS,
} from "./token";

export { createSessionToken, readSessionToken, SESSION_MAX_AGE_SECONDS };

export const SESSION_COOKIE = "sc_session";
export const STATE_COOKIE = "sc_oauth_state";
export const NEXT_COOKIE = "sc_oauth_next";

export function cookieOptions(secure: boolean, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge,
  };
}

/** Discord id of the signed-in user, or null (also null when login is off). */
export async function currentDiscordId(): Promise<string | null> {
  const config = authConfig();
  if (!config) return null;
  const store = await cookies();
  return readSessionToken(store.get(SESSION_COOKIE)?.value, config.sessionSecret);
}

export async function setSessionCookie(discordId: string): Promise<void> {
  const config = authConfig();
  if (!config) throw new Error("Discord login is not configured.");
  const store = await cookies();
  store.set(
    SESSION_COOKIE,
    createSessionToken(discordId, config.sessionSecret),
    cookieOptions(config.secureCookies, SESSION_MAX_AGE_SECONDS),
  );
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
