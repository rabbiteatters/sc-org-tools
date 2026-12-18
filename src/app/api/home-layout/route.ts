import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/auth/accounts";
import { resolveHomeLayoutForUser } from "@/lib/auth/home-layouts";
import { normalizeOrgSid } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

/** Resolved homepage layout for the signed-in user (personal or org scope). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const sid = normalizeOrgSid(url.searchParams.get("org"));
  const row = await currentAccount();
  const resolved = await resolveHomeLayoutForUser({
    discordId: row?.discord_id ?? null,
    orgSid: sid,
  });
  return NextResponse.json({
    ok: true,
    orgSid: sid,
    signedIn: Boolean(row),
    ...resolved,
  });
}
