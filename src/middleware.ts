import { NextResponse, type NextRequest } from "next/server";
import { normalizeBetaCode } from "@/lib/auth/beta-invite-path";

/**
 * - Stamps `x-sc-pathname` so server layouts (BetaAccessGate) can allow `/invite/*`.
 * - Turns `?invite=<code>` into `/invite/<code>` (keeps other query params).
 */
export function middleware(request: NextRequest) {
  const url = request.nextUrl.clone();
  // Discord OAuth returns `?code=` on the callback. Never treat that as an invite.
  const oauthCallback = url.pathname.includes("/api/auth/");
  const inviteParam = oauthCallback
    ? null
    : (url.searchParams.get("invite") ?? url.searchParams.get("code"));
  if (inviteParam) {
    const code = normalizeBetaCode(inviteParam);
    if (code.length >= 6) {
      const base = url.pathname === "/beta" || url.pathname.startsWith("/beta/")
        ? "/beta"
        : "";
      url.pathname = `${base}/invite/${encodeURIComponent(code)}`;
      url.searchParams.delete("invite");
      url.searchParams.delete("code");
      return NextResponse.redirect(url);
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-sc-pathname", request.nextUrl.pathname);
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

export const config = {
  matcher: [
    /*
     * Skip Next internals and static assets. Invite + gate need every app route.
     */
    "/",
    "/beta",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
