import { NextResponse, type NextRequest } from "next/server";
import { upsertLogin } from "@/lib/auth/accounts";
import { authConfig } from "@/lib/auth/config";
import {
  DiscordError,
  exchangeCode,
  fetchDiscordUser,
  fetchGuildMember,
  type GuildMember,
} from "@/lib/auth/discord";
import {
  cookieOptions,
  createSessionToken,
  NEXT_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  STATE_COOKIE,
} from "@/lib/auth/session";
import { takeToken } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const config = authConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/account?auth=not_configured", request.url));
  }
  const back = (auth: string, next = "/account") => {
    const url = new URL(next, config.origin);
    if (auth) url.searchParams.set("auth", auth);
    const response = NextResponse.redirect(url);
    response.cookies.delete(STATE_COOKIE);
    response.cookies.delete(NEXT_COOKIE);
    return response;
  };

  const params = request.nextUrl.searchParams;
  const state = params.get("state");
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (!state || !expected || state !== expected) return back("bad_state");
  if (params.get("error")) return back("denied");
  const code = params.get("code");
  if (!code) return back("denied");

  const limit = takeToken("discord:login", 30, 60_000);
  if (!limit.ok) return back("rate_limited");

  try {
    const token = await exchangeCode(config, code);
    const user = await fetchDiscordUser(token);
    let guild: GuildMember | null = null;
    if (config.guildId) {
      guild = await fetchGuildMember(token, config.guildId);
      if (!guild) return back("not_in_guild");
    }
    await upsertLogin(user, guild);
    const rawNext = request.cookies.get(NEXT_COOKIE)?.value ?? "/account";
    const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/account";
    const response = back("", next);
    response.cookies.set(
      SESSION_COOKIE,
      createSessionToken(user.id, config.sessionSecret),
      cookieOptions(config.secureCookies, SESSION_MAX_AGE_SECONDS),
    );
    return response;
  } catch (error) {
    return back(error instanceof DiscordError ? error.code : "failed");
  }
}
