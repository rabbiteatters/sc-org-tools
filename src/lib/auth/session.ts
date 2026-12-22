import { cookies } from "next/headers";
import { cookiePath, isBetaChannel } from "@/lib/channel";
import { authConfig } from "./config";
import {
  createSessionToken,
  readSessionToken,
  SESSION_MAX_AGE_SECONDS,
} from "./token";

export { createSessionToken, readSessionToken, SESSION_MAX_AGE_SECONDS };

/** Distinct name on beta so a live session is stored separately from the beta slot. */
export const SESSION_COOKIE = isBetaChannel() ? "sc_session_beta" : "sc_session";
/** Live cookie is `Path=/`, so the browser also sends it on `/beta` requests. */
export const PROD_SESSION_COOKIE = "sc_session";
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
  const own = readSessionToken(store.get(SESSION_COOKIE)?.value, config.sessionSecret);
  if (own) return String(own);
  // Semi-linked slots: if beta has no session yet, accept a live cookie that
  // verifies with this process secret (same SESSION_SECRET on both slots).
  if (isBetaChannel() && SESSION_COOKIE !== PROD_SESSION_COOKIE) {
    const live = readSessionToken(
      store.get(PROD_SESSION_COOKIE)?.value,
      config.sessionSecret,
    );
    return live ? String(live) : null;
  }
  return null;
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
  const secure = authConfig()?.secureCookies ?? true;
  store.set(SESSION_COOKIE, "", {
    ...cookieOptions(secure, 0),
    maxAge: 0,
  });
  // Beta may have accepted the live Path=/ cookie. Clear it too or logout
  // would immediately sign the same account back in.
  if (isBetaChannel() && SESSION_COOKIE !== PROD_SESSION_COOKIE) {
    store.set(PROD_SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 0,
    });
  }
}
