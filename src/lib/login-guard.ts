/** Pure helpers for the login flow (kept out of the "use server" file so they can be unit-tested). */

export const GENERIC_LOGIN_ERROR = "Invalid email or password, or account temporarily locked";

const SAFE_PATH = /^\/(?!\/)[^\\\u0000-\u001f]*$/;

/** Post-login redirect target: same-origin absolute paths only (no //host, backslashes, control chars, /login). */
export function safeNext(value: unknown): string {
  const fallback = "/dashboard";
  if (typeof value !== "string" || !SAFE_PATH.test(value) || value.startsWith("/login")) return fallback;
  try {
    if (new URL(value, "http://x").origin !== "http://x") return fallback;
    // Also reject paths that only become dangerous once percent-decoded (e.g. /%5Cevil.com, /%2F%2Fevil.com).
    if (!SAFE_PATH.test(decodeURIComponent(value))) return fallback;
  } catch {
    return fallback;
  }
  return value;
}

export type Throttle = {
  /** Records an attempt; returns false when the key has exceeded its allowance for the current window. */
  hit(key: string, now?: number): boolean;
  clear(key: string): void;
  size(): number;
};

/** In-memory fixed-window attempt counter. Bounded: expired entries are purged, then the oldest are evicted. */
export function createThrottle(max = 10, windowMs = 15 * 60_000, maxKeys = 5000): Throttle {
  const map = new Map<string, { count: number; resetAt: number }>();
  return {
    hit(key, now = Date.now()) {
      let e = map.get(key);
      if (!e || e.resetAt <= now) {
        if (map.size >= maxKeys) {
          for (const [k, v] of map) if (v.resetAt <= now) map.delete(k);
          while (map.size >= maxKeys) {
            const oldest = map.keys().next();
            if (oldest.done) break;
            map.delete(oldest.value);
          }
        }
        e = { count: 0, resetAt: now + windowMs };
        map.set(key, e);
      }
      e.count += 1;
      return e.count <= max;
    },
    clear(key) {
      map.delete(key);
    },
    size: () => map.size,
  };
}
