export const remainingWaitMinutes = (untilMs, nowMs) => Math.max(1, Math.ceil((untilMs - nowMs) / 60000));

export function quotaRetryAt(rows, max, windowMs) {
  if (rows.length < max) return null;
  return new Date(rows[rows.length - max].createdAt).getTime() + windowMs;
}

export function rememberCooldown(reasons, until, key, reason, expiry) {
  if (reasons.has(key) && (!until.has(key) || reasons.get(key) !== reason)) return;
  reasons.set(key, reason);
  until.set(key, Math.max(until.get(key) || 0, expiry));
}
