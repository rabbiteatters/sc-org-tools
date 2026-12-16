import { buildSeed, emptyState } from "./seed";
import type { PreviewState } from "./types";

const STORAGE_KEY = "sc-org-preview-state-v1";

const serverState = emptyState();
let state: PreviewState | null = null;
const listeners = new Set<() => void>();

function readStored(): PreviewState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PreviewState>;
    if (parsed.version !== 1) return null;
    const merged = { ...emptyState(), ...parsed } as PreviewState;
    return {
      ...merged,
      mining: merged.mining.map((entry) => ({
        ...entry,
        run_id: entry.run_id ?? entry.id,
        ore_quality: entry.ore_quality ?? null,
        quality: entry.quality ?? null,
        source: entry.source === "picked_up" ? "picked_up" : "mined",
      })),
    };
  } catch {
    return null;
  }
}

function persist(next: PreviewState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the demo keeps working in memory for this tab.
  }
}

function ensureLoaded(): PreviewState {
  if (state) return state;
  const stored = readStored();
  state = stored ?? buildSeed(Date.now());
  if (!stored) persist(state);
  return state;
}

function emit() {
  for (const listener of listeners) listener();
}

export function getPreviewState(): PreviewState {
  return ensureLoaded();
}

export function getServerPreviewState(): PreviewState {
  return serverState;
}

export function subscribePreviewState(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    state = readStored() ?? buildSeed(Date.now());
    emit();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function mutatePreviewState(
  update: (draft: PreviewState) => PreviewState,
): void {
  const next = update(ensureLoaded());
  state = next;
  persist(next);
  emit();
}

export function resetPreviewState(): void {
  const next = buildSeed(Date.now());
  state = next;
  persist(next);
  try {
    window.localStorage.removeItem("sc-org-preview-landing-auth-v1");
  } catch {
    // ignore
  }
  emit();
}

export function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
