import { NextResponse } from "next/server";
import {
  applyPatchEvent,
  dismissPatchEvent,
  getGameVersionStatus,
} from "@/lib/game-version";

export const dynamic = "force-dynamic";

/** Live Star Citizen version + pending patch signals for the UI. */
export async function GET() {
  try {
    const status = await getGameVersionStatus();
    return NextResponse.json(status);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Game version check failed",
      },
      { status: 500 },
    );
  }
}

type PostBody = {
  action?: "apply" | "dismiss";
  eventId?: string;
  wipe?: boolean | null;
  homeAfter?: string | null;
  clearWipedInventory?: boolean;
  notes?: string | null;
};

/** Apply or dismiss a pending patch event (same gates as the banner actions). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as PostBody;
    const eventId = body.eventId?.trim();
    if (!eventId) {
      return NextResponse.json({ error: "eventId is required" }, { status: 400 });
    }
    if (body.action === "dismiss") {
      const event = await dismissPatchEvent(eventId);
      return NextResponse.json({ ok: true, event });
    }
    if (body.action === "apply") {
      const event = await applyPatchEvent(eventId, {
        wipe: body.wipe,
        homeAfter: body.homeAfter,
        clearWipedInventory: body.clearWipedInventory,
        notes: body.notes,
      });
      return NextResponse.json({ ok: true, event });
    }
    return NextResponse.json(
      { error: "action must be apply or dismiss" },
      { status: 400 },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Game version update failed",
      },
      { status: 400 },
    );
  }
}
