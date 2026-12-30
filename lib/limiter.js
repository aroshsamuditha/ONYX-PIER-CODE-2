// Small in-memory rate limiter: `max` hits per `windowMs` for each key.
export function createLimiter({ max, windowMs, now = Date.now }) {
  const hits = new Map();
  return function allow(key) {
    const t = now();
    if (hits.size > 5000) for (const [k, v] of hits) if (t - v.at(-1) > windowMs) hits.delete(k);
    const recent = (hits.get(key) || []).filter((x) => t - x < windowMs);
    if (recent.length >= max) return false;
    recent.push(t);
    hits.set(key, recent);
    return true;
  };
}
