"use server";

import { revalidatePath } from "next/cache";
import {
  applyPatchEvent,
  dismissPatchEvent,
  type ApplyPatchInput,
} from "@/lib/game-version";

export type GameVersionActionResult =
  | { ok: true; notice: string }
  | { ok: false; error: string };

function fail(error: unknown, fallback: string): GameVersionActionResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : fallback,
  };
}

function refresh() {
  revalidatePath("/", "layout");
}

export async function applyGamePatchAction(
  eventId: string,
  input: ApplyPatchInput = {},
): Promise<GameVersionActionResult> {
  try {
    const event = await applyPatchEvent(eventId, input);
    refresh();
    const parts: string[] = [`Acknowledged ${event.toVersion}.`];
    if (event.wipe) {
      parts.push(
        event.lostItemCount > 0
          ? `Wipe recorded — ${event.lostItemCount} tracked line${event.lostItemCount === 1 ? "" : "s"} reported lost.`
          : "Wipe recorded — no tracked inventory at detection.",
      );
    }
    if (event.homeChanged && event.homeAfter) {
      parts.push(
        `Home → ${event.homeAfter} (${event.itemsMoved} mining line${event.itemsMoved === 1 ? "" : "s"} moved).`,
      );
    }
    return { ok: true, notice: parts.join(" ") };
  } catch (error) {
    return fail(error, "Could not apply patch update.");
  }
}

export async function dismissGamePatchAction(
  eventId: string,
): Promise<GameVersionActionResult> {
  try {
    const event = await dismissPatchEvent(eventId);
    refresh();
    return {
      ok: true,
      notice: `Dismissed patch notice for ${event.toVersion} without moving or clearing inventory.`,
    };
  } catch (error) {
    return fail(error, "Could not dismiss patch update.");
  }
}
