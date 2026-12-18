import { cookies } from "next/headers";
import { cookiePath, isBetaChannel } from "@/lib/channel";
import { authConfig } from "./config";
import {
  createSessionToken,
  readSessionToken,
  SESSION_MAX_AGE_SECONDS,
} from "./token";

export { createSessionToken, readSessionToken, SESSION_MAX_AGE_SECONDS };

/** Distinct name on beta so a prod `path=/` cookie is never mistaken for a beta session. */
export const SESSION_COOKIE = isBetaChannel() ? "sc_session_beta" : "sc_session";
export const STATE_COOKIE = isBetaChannel() ? "sc_oauth_state_beta" : "sc_oauth_state";
export const NEXT_COOKIE = isBetaChannel() ? "sc_oauth_next_beta" : "sc_oauth_next";

export function cookieOptions(secure: boolean, maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: cookiePath(),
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
  store.set(SESSION_COOKIE, "", {
    ...cookieOptions(authConfig()?.secureCookies ?? true, 0),
    maxAge: 0,
  });
}
