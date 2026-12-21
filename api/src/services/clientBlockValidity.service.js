const DAY_MS = 86_400_000;
export const blockFields = { isBlocked: true, blockExpiresAt: true };

export function parseBlockDuration(value) {
  if (value === undefined || value === null) return null;
  if (value === 15 || value === 30) return value;
  throw { status: 400, message: 'Selecione 15 dias, 30 dias ou por tempo indeterminado.' };
}

export function blockExpiration(days, approvedAt) {
  return days == null ? null : new Date(approvedAt.getTime() + parseBlockDuration(days) * DAY_MS);
}

export function hasActiveBlock(subject, now = new Date()) {
  return Boolean(subject?.isBlocked && (subject.blockExpiresAt == null || new Date(subject.blockExpiresAt) > now));
}

export function activeBlockWhere(now = new Date()) {
  return { isBlocked: true, OR: [{ blockExpiresAt: null }, { blockExpiresAt: { gt: now } }] };
}

export function noActiveBlockWhere(now = new Date()) {
  return { OR: [{ isBlocked: false }, { blockExpiresAt: { lte: now } }] };
}
