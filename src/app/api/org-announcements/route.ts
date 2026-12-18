import { NextResponse } from "next/server";
import { listOrgAnnouncements } from "@/lib/auth/org-announcements";
import { normalizeOrgSid } from "@/lib/app-paths";

export const dynamic = "force-dynamic";

/** Published org announcements for homepage widgets (read-only). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const sid = normalizeOrgSid(url.searchParams.get("org"));
  if (!sid) {
    return NextResponse.json({ ok: false, error: "org query required" }, { status: 400 });
  }
  const announcements = await listOrgAnnouncements(sid);
  return NextResponse.json({ ok: true, orgSid: sid, announcements });
}
