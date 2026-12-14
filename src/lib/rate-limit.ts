/**
 * In-memory sliding-window limiter. Per server instance only: it protects RSI
 * and Discord from bursts, while longer cooldowns (org re-check) are also
 * enforced from timestamps stored in the database.
 */
const windows = new Map<string, number[]>();

export type LimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function takeToken(key: string, max: number, windowMs: number): LimitResult {
  const now = Date.now();
  const recent = (windows.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) {
    windows.set(key, recent);
    return {
      ok: false,
      retryAfterSeconds: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)),
    };
  }
  recent.push(now);
  windows.set(key, recent);
  if (windows.size > 5000) {
    for (const [name, stamps] of windows) {
      if (stamps.every((at) => now - at >= windowMs)) windows.delete(name);
    }
  }
  return { ok: true };
}
