import { CLIENT_BLOCK_APPROVAL } from './clientBlockReview.service.js';
import { activeBlockWhere } from './clientBlockValidity.service.js';

export function guestBlockWhere(unitId, input = '', now = new Date(), minimumLetters = 3) {
  if (!unitId || typeof input !== 'string' || input.length > 100) return null;
  const query = input.trim();
  if (query && (!/^[\p{L}\p{M}\d\s.'’\-]+$/u.test(query) || (query.match(/\p{L}/gu)?.length ?? 0) < minimumLetters)) return null;
  return {
    unitId, category: CLIENT_BLOCK_APPROVAL, subjectClientAccountId: null, reviewStatus: 'APPROVED',
    isBlock: true, player: activeBlockWhere(now), checkIn: { clientAccountId: null, shift: { unitId } },
    OR: [{ blockExpiresAt: null }, { blockExpiresAt: { gt: now } }],
    ...(query ? { AND: query.split(/\s+/).map((word) => ({
      OR: [{ subjectName: { startsWith: word } }, { subjectName: { contains: ' ' + word } }]
    })) } : {})
  };
}

export function guestBlockView(incident, showReason = false) {
  return {
    id: incident.id, name: incident.subjectName, blockedAt: incident.reviewedAt,
    occurredAt: incident.occurredAt, comandaCode: incident.checkIn?.comandaCode,
    blockExpiresAt: incident.blockExpiresAt ?? null,
    ...(showReason ? { reason: incident.blockReason } : {})
  };
}
