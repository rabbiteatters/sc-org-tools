/** Snapshot line captured before applying a patch update. */
export type InventorySnapshotLine = {
  kind: "mining" | "stock";
  id: string;
  name: string;
  quantity: number;
  location: string | null;
  category: string | null;
};

export type WipeConfidence = "known" | "heuristic" | "manual" | "unknown";

export type PatchEventStatus = "pending" | "applied" | "dismissed";

export type GameVersionSource = "scmdb" | "uex" | "fallback" | "cached";

export type LiveGameVersion = {
  /** Prefer full build string when known, e.g. 4.10.3-live.13220821 */
  version: string;
  /** Short channel version, e.g. 4.10.3 */
  shortVersion: string;
  channel: "live" | "ptu" | "unknown";
  source: GameVersionSource;
  fetchedAt: string;
  statusMessage: string;
};

export type PatchSignal = {
  wipe: boolean | null;
  wipeConfidence: WipeConfidence;
  /** New default / reset home location after this patch, if known. */
  homeAfter: string | null;
  notes: string | null;
};

export type GamePatchEvent = {
  id: string;
  fromVersion: string | null;
  toVersion: string;
  detectedAt: string;
  wipe: boolean | null;
  wipeConfidence: WipeConfidence;
  homeBefore: string | null;
  homeAfter: string | null;
  homeChanged: boolean;
  itemsMoved: number;
  lostItemCount: number;
  status: PatchEventStatus;
  notes: string | null;
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  appliedAt: string | null;
};

export type GameVersionState = {
  liveVersion: string | null;
  shortVersion: string | null;
  channel: string | null;
  source: string | null;
  checkedAt: string | null;
  acknowledgedVersion: string | null;
  acknowledgedAt: string | null;
};

export type GameVersionStatus = {
  live: LiveGameVersion;
  state: GameVersionState;
  /** True when live differs from the last acknowledged version. */
  updateAvailable: boolean;
  pending: GamePatchEvent | null;
  /** Snapshot taken when the pending patch was detected. */
  inventorySnapshot: InventorySnapshotLine[] | null;
  /** Lost lines after apply (or pre-patch preview when wipe is expected). */
  lostReport: InventorySnapshotLine[] | null;
  canManage: boolean;
};
