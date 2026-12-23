import { isChatStaff } from './staffPortalPolicy.js';

export const HR_ANNOUNCEMENT = 'HR_ANNOUNCEMENT';

export function canManageHrAnnouncements(actor) {
  return Boolean(actor?.id && actor.unitId && actor.role === 'ADMIN' && actor.effectiveRole !== 'SYSTEM');
}

export function isAnnouncementRecipient(user, unitId) {
  return Boolean(user?.unitId === unitId && isChatStaff(user));
}

export function parseHrAnnouncement(input) {
  if (!input || typeof input !== 'object') return null;
  const { title, body, requestId, audience } = input;
  if (audience !== 'UNIT' || typeof title !== 'string' || typeof body !== 'string' ||
      typeof requestId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return null;
  const clean = { title: title.trim(), body: body.trim(), requestId: requestId.toLowerCase() };
  if (!clean.title || clean.title.length > 120 || !clean.body || clean.body.length > 2000) return null;
  return clean;
}

export function isSameAnnouncement(record, actor, data) {
  return Boolean(record && record.unitId === actor.unitId && record.createdById === actor.id &&
    record.metadata?.type === HR_ANNOUNCEMENT && record.title === data.title && record.body === data.body);
}
