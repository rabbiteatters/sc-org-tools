import { NextResponse } from "next/server";
import { buildChannelLabel, buildSha } from "@/lib/build-info";

export const dynamic = "force-dynamic";

/** Live app tip SHA for the client update toast (no-store). */
export async function GET() {
  return NextResponse.json(
    {
      sha: buildSha(),
      channel: buildChannelLabel(),
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}
