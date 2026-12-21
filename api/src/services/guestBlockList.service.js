import { CLIENT_BLOCK_APPROVAL } from './clientBlockReview.service.js';

export function guestBlockWhere(unitId, input = '') {
  if (!unitId || typeof input !== 'string' || input.length > 100) return null;
  const query = input.trim();
  if (query && (!/^[\p{L}\p{M}\d\s.'’\-]+$/u.test(query) || (query.match(/\p{L}/gu)?.length ?? 0) < 3)) return null;
  return {
    unitId, category: CLIENT_BLOCK_APPROVAL, subjectClientAccountId: null, reviewStatus: 'APPROVED',
    isBlock: true, player: { isBlocked: true }, checkIn: { clientAccountId: null, shift: { unitId } },
    ...(query ? { AND: query.split(/\s+/).map((word) => ({
      OR: [{ subjectName: { startsWith: word } }, { subjectName: { contains: ' ' + word } }]
    })) } : {})
  };
}

export function guestBlockView(incident, showReason = false) {
  return {
    id: incident.id, name: incident.subjectName, blockedAt: incident.reviewedAt,
    occurredAt: incident.occurredAt, comandaCode: incident.checkIn?.comandaCode,
    ...(showReason ? { reason: incident.blockReason } : {})
  };
}
