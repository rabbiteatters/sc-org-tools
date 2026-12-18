/**
 * Browser-side game version for the static GitHub Pages preview.
 * Uses the same public feeds as the live app (SCMDB → UEX → fallback) and
 * persists acknowledgement in localStorage (no Postgres).
 */

import {
  FALLBACK_LIVE_VERSION,
  FALLBACK_SHORT_VERSION,
} from "@/lib/game-version-fallback";
import { resolvePatchSignal } from "@/lib/game-version-signals";
import type {
  GamePatchEvent,
  InventorySnapshotLine,
  LiveGameVersion,
} from "@/lib/game-version-types";
import { getPreviewState, mutatePreviewState } from "./store";

const ACK_KEY = "sc-org-preview-game-version-ack-v1";
const SCMDB_MIRROR =
  "https://raw.githubusercontent.com/KrovaxCode/SCMDB_DATA/main/data/versions.json";
const UEX_VERSIONS = "https://api.uexcorp.uk/2.0/game_versions";

type AckState = {
  acknowledgedVersion: string | null;
  acknowledgedAt: string | null;
};

function shortOf(version: string): string {
  const match = version.trim().match(/^(\d+\.\d+(?:\.\d+)?)/);
  return match?.[1] ?? version.trim();
}

function channelOf(version: string): LiveGameVersion["channel"] {
  if (/-ptu\./i.test(version) || /-evocati\./i.test(version)) return "ptu";
  if (/-live\./i.test(version)) return "live";
  return "live";
}

function versionsDiffer(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return Boolean(a || b);
  if (a === b) return false;
  const shortA = shortOf(a);
  const shortB = shortOf(b);
  if (shortA === shortB && (a === shortA || b === shortB)) return false;
  return true;
}

function readAck(): AckState {
  try {
    const raw = window.localStorage.getItem(ACK_KEY);
    if (!raw) return { acknowledgedVersion: null, acknowledgedAt: null };
    const parsed = JSON.parse(raw) as AckState;
    return {
      acknowledgedVersion: parsed.acknowledgedVersion ?? null,
      acknowledgedAt: parsed.acknowledgedAt ?? null,
    };
  } catch {
    return { acknowledgedVersion: null, acknowledgedAt: null };
  }
}

function writeAck(version: string): void {
  const next: AckState = {
    acknowledgedVersion: version,
    acknowledgedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(ACK_KEY, JSON.stringify(next));
}

async function fetchLive(): Promise<LiveGameVersion> {
  const now = new Date().toISOString();
  try {
    const response = await fetch(SCMDB_MIRROR, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`SCMDB HTTP ${response.status}`);
    const rows = (await response.json()) as Array<{ version?: string }>;
    const liveRow =
      rows.find((row) => /-live\./i.test(row.version ?? "")) ?? rows[0];
    const version = liveRow?.version?.trim();
    if (!version) throw new Error("SCMDB empty");
    return {
      version,
      shortVersion: shortOf(version),
      channel: channelOf(version),
      source: "scmdb",
      fetchedAt: now,
      statusMessage: `Live build from SCMDB versions.json (${version}).`,
    };
  } catch {
    try {
      const response = await fetch(UEX_VERSIONS, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`UEX HTTP ${response.status}`);
      const body = (await response.json()) as {
        data?: { live?: string };
      };
      const short = body.data?.live?.trim();
      if (!short) throw new Error("UEX empty");
      return {
        version: short,
        shortVersion: short,
        channel: "live",
        source: "uex",
        fetchedAt: now,
        statusMessage: `Live channel from UEX game_versions (${short}).`,
      };
    } catch {
      return {
        version: FALLBACK_LIVE_VERSION,
        shortVersion: FALLBACK_SHORT_VERSION,
        channel: "live",
        source: "fallback",
        fetchedAt: now,
        statusMessage: `Fallback bundled live version (${FALLBACK_LIVE_VERSION}).`,
      };
    }
  }
}

function snapshotInventory(): InventorySnapshotLine[] {
  const state = getPreviewState();
  const lines: InventorySnapshotLine[] = [];
  for (const entry of state.mining) {
    lines.push({
      kind: "mining",
      id: entry.id,
      name: entry.material_name,
      quantity: entry.quantity,
      location: entry.location ?? null,
      category: "material",
    });
  }
  for (const item of state.stock) {
    lines.push({
      kind: "stock",
      id: item.id,
      name: item.item_name,
      quantity: item.quantity,
      location: null,
      category: item.category,
    });
  }
  return lines;
}

export type PreviewGameVersionStatus = {
  live: LiveGameVersion;
  acknowledgedVersion: string | null;
  updateAvailable: boolean;
  pending: GamePatchEvent | null;
  inventorySnapshot: InventorySnapshotLine[];
};

export async function getPreviewGameVersionStatus(): Promise<PreviewGameVersionStatus> {
  const live = await fetchLive();
  let ack = readAck();
  if (!ack.acknowledgedVersion) {
    writeAck(live.version);
    ack = readAck();
  }

  const updateAvailable = versionsDiffer(live.version, ack.acknowledgedVersion);
  const inventorySnapshot = snapshotInventory();
  let pending: GamePatchEvent | null = null;

  if (updateAvailable) {
    const signal = resolvePatchSignal(ack.acknowledgedVersion, live.version);
    const homeBefore =
      getPreviewState().mining.find((row) => row.location?.trim())?.location ??
      null;
    const homeAfter = signal.homeAfter?.trim() || null;
    const homeChanged = Boolean(
      homeAfter &&
        (!homeBefore || homeAfter.toLowerCase() !== homeBefore.toLowerCase()),
    );
    pending = {
      id: `preview-${live.version}`,
      fromVersion: ack.acknowledgedVersion,
      toVersion: live.version,
      detectedAt: live.fetchedAt,
      wipe: signal.wipe,
      wipeConfidence: signal.wipeConfidence,
      homeBefore,
      homeAfter,
      homeChanged,
      itemsMoved: 0,
      lostItemCount: signal.wipe ? inventorySnapshot.length : 0,
      status: "pending",
      notes: signal.notes,
      acknowledgedBy: null,
      acknowledgedAt: null,
      appliedAt: null,
    };
  }

  return {
    live,
    acknowledgedVersion: ack.acknowledgedVersion,
    updateAvailable,
    pending,
    inventorySnapshot,
  };
}

export type PreviewApplyInput = {
  wipe?: boolean | null;
  homeAfter?: string | null;
  clearWipedInventory?: boolean;
};

export function applyPreviewPatch(
  liveVersion: string,
  input: PreviewApplyInput = {},
): { itemsMoved: number; lostItemCount: number } {
  const statusSignal = resolvePatchSignal(readAck().acknowledgedVersion, liveVersion);
  const wipe = input.wipe === undefined ? statusSignal.wipe : input.wipe;
  const homeAfter = input.homeAfter?.trim() || statusSignal.homeAfter || null;
  const snapshot = snapshotInventory();
  let itemsMoved = 0;
  let lostItemCount = 0;

  if (wipe) {
    lostItemCount = snapshot.length;
    if (input.clearWipedInventory) {
      mutatePreviewState((draft) => ({
        ...draft,
        mining: [],
        stock: [],
      }));
    }
  } else if (homeAfter) {
    const before = getPreviewState().mining.filter(
      (entry) => (entry.location ?? "") !== homeAfter,
    ).length;
    mutatePreviewState((draft) => ({
      ...draft,
      mining: draft.mining.map((entry) =>
        (entry.location ?? "") === homeAfter
          ? entry
          : { ...entry, location: homeAfter },
      ),
    }));
    itemsMoved = before;
  }

  writeAck(liveVersion);
  return { itemsMoved, lostItemCount };
}

export function dismissPreviewPatch(liveVersion: string): void {
  writeAck(liveVersion);
}
