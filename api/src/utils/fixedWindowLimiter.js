export function createFixedWindowLimiter({ limit, windowMs, maxKeys = 10000, now = Date.now }) {
  const entries = new Map();
  return (key) => {
    const time = now();
    const existing = entries.get(key);
    if (existing && existing.resetAt > time) {
      if (existing.count >= limit) return false;
      existing.count += 1;
      return true;
    }
    if (!existing && entries.size >= maxKeys) {
      for (const [id, value] of entries) {
        if (value.resetAt <= time) entries.delete(id);
      }
      if (entries.size >= maxKeys) return false;
    }
    entries.set(key, { count: 1, resetAt: time + windowMs });
    return true;
  };
}
