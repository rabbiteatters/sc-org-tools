import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth/config";
import { buildAuthorizeUrl } from "@/lib/auth/discord";
import { cookieOptions, NEXT_COOKIE, STATE_COOKIE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const STATE_MAX_AGE_SECONDS = 600;

/** Only same-site paths: never redirect off to a caller-supplied URL. */
function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/account";
  }
  return value;
}

export async function GET(request: Request) {
  const config = authConfig();
  if (!config) {
    return NextResponse.redirect(new URL("/account?auth=not_configured", request.url));
  }
  const state = randomBytes(24).toString("base64url");
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const response = NextResponse.redirect(buildAuthorizeUrl(config, state));
  const options = cookieOptions(config.secureCookies, STATE_MAX_AGE_SECONDS);
  response.cookies.set(STATE_COOKIE, state, options);
  response.cookies.set(NEXT_COOKIE, next, options);
  return response;
}
