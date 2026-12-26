import { isStaffPortalRole, resolveEffectiveRole } from '../utils/rbac.js';

export const LIMITED_STAFF_HASH_PREFIX = 'staffportal:v1:';
const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$[A-Za-z0-9./]{53}$/;

export function provisionLimitedStaffHash(hash) {
  if (!BCRYPT_HASH.test(String(hash || ''))) throw new Error('Invalid bcrypt hash');
  return LIMITED_STAFF_HASH_PREFIX + hash;
}

export function limitedStaffCredential(user) {
  if (user?.role !== 'NONE' || !user.username || /^noaccess_/i.test(user.username)) return null;
  const stored = String(user.password || '');
  if (!stored.startsWith(LIMITED_STAFF_HASH_PREFIX)) return null;
  const hash = stored.slice(LIMITED_STAFF_HASH_PREFIX.length);
  return BCRYPT_HASH.test(hash) ? hash : null;
}

export function staffCredential(user) {
  if (user?.role === 'NONE') return limitedStaffCredential(user);
  return isStaffPortalRole(user?.role) && BCRYPT_HASH.test(String(user?.password || ''))
    ? user.password : null;
}

export function canAuthenticateStaff(user) {
  return Boolean(user?.isActive && staffCredential(user));
}

export function isChatStaff(user) {
  return Boolean(canAuthenticateStaff(user) &&
    resolveEffectiveRole(user.role, user.staffProfile?.position ?? user.position) !== 'SYSTEM');
}

export const chatStaffCredentialFilter = {
  OR: [
    { role: { not: 'NONE' } },
    { role: 'NONE', username: { not: { startsWith: 'noaccess_' } },
      password: { startsWith: LIMITED_STAFF_HASH_PREFIX } }
  ]
};

const SEGMENT = '[a-zA-Z0-9_-]{1,128}';
const ROUTES = [
  ['GET', /^\/api\/auth\/me$/],
  ['GET', /^\/api\/profile\/me$/],
  ['GET', /^\/api\/profile\/tutorials$/],
  ['POST', /^\/api\/profile\/tutorials\/(?:staff_home|card_me_(?:point|schedule|requests|docs|develop|participate)|card_common_(?:chat|settings|notifications))\/(?:start|finish|replay)$/],
  ['PATCH', /^\/api\/profile\/(?:me|preferences|password)$/],
  ['GET', /^\/api\/solides\/me$/],
  ['GET', /^\/api\/solides\/me\/profiler$/],
  ['GET', /^\/api\/solides\/me\/(?:schedule|schedule-changes)$/],
  ['GET', /^\/api\/solides\/me\/(?:adjustments|history|balance|request-reasons)$/],
  ['GET', /^\/api\/solides\/me\/web-punch$/],
  ['POST', /^\/api\/solides\/me\/web-punch$/],
  ['DELETE', /^\/api\/solides\/me\/web-punch\/credentials$/],
  ['POST', /^\/api\/solides\/me\/requests$/],
  ['GET', /^\/api\/hr\/status$/],
  ['GET', /^\/api\/hr\/me\/(?:survey|suggestion|onboarding|training|pdi)$/],
  ['POST', /^\/api\/hr\/me\/suggestion$/],
  ['PATCH', new RegExp('^/api/hr/me/assignments/' + SEGMENT + '$')],
  ['GET', /^\/api\/health\/speed$/],
  ['GET', /^\/api\/notifications$/],
  ['PATCH', new RegExp('^/api/notifications/(?:read-all|' + SEGMENT + '/read)$')],
  ['GET', /^\/api\/chat\/(?:contacts|conversations|groups)$/],
  ['POST', /^\/api\/chat\/(?:conversations\/direct|groups)$/],
  ['GET', new RegExp('^/api/chat/(?:conversations|groups)/' + SEGMENT + '/messages$')],
  ['POST', new RegExp('^/api/chat/(?:conversations/' + SEGMENT + '/messages|groups/' + SEGMENT + '/(?:messages|invites|leave))$')],
  ['PATCH', new RegExp('^/api/chat/(?:conversations/' + SEGMENT + '/read|group-invites/' + SEGMENT + '|groups/' + SEGMENT + '/members/' + SEGMENT + ')$')],
  ['GET', new RegExp('^/api/media/(?:team|wallpapers)/' + SEGMENT + '/[a-f0-9-]{36}\\.(?:jpg|png|webp|gif)$')]
];

export function limitedStaffRouteAllowed(method, mountedPath) {
  const path = String(mountedPath || '').replace(/\/$/, '');
  const verb = String(method || '').toUpperCase();
  return ROUTES.some(([allowedMethod, allowedPath]) =>
    allowedMethod === verb && allowedPath.test(path));
}

export function isConfiguredHrContact(user, callerUnitId, configuredIds = process.env.VORTICE_HR_CONTACT_IDS) {
  if (!callerUnitId || user?.unitId !== callerUnitId || !isChatStaff(user)) return false;
  return String(configuredIds || '').split(',').map(id => id.trim()).filter(Boolean).includes(user.id);
}

const portalError = (status, message) => Object.assign(new Error(message), { status });

export function planStaffCredentials({ requestedRole, data, existing, actorRole }) {
  if (data.portalAccessEnabled !== undefined && typeof data.portalAccessEnabled !== 'boolean') {
    throw portalError(400, 'Informe uma opção de acesso válida.');
  }
  const wasLimited = Boolean(limitedStaffCredential(existing));
  const portalEnabled = requestedRole === 'NONE' && (data.portalAccessEnabled ?? wasLimited);
  const username = String(data.username || '').trim().replace(/^@+/, '').toLowerCase().replace(/\s/g, '');
  const rawPassword = String(data.password || '').trim();
  const isChange = wasLimited !== portalEnabled || (portalEnabled && (username !== existing?.username || rawPassword.length > 0));
  if (requestedRole === 'NONE' && isChange && !['ADMIN', 'DEVELOPER'].includes(actorRole)) {
    throw portalError(403, 'Apenas Gerência ou DEV podem alterar o acesso limitado.');
  }
  if (requestedRole === 'NONE' && !portalEnabled) {
    return { portalEnabled, username: null, rawPassword: '', replaceWithRandom: !existing || wasLimited || existing.role !== 'NONE' || !/^noaccess_/i.test(existing.username) };
  }
  if (!username || /^noaccess_/i.test(username) || (portalEnabled && !/^[a-z0-9][a-z0-9._-]{2,99}$/.test(username))) {
    throw portalError(400, 'Informe um nome de usuário de acesso válido.');
  }
  const requiresPassword = !existing || (existing.role === 'NONE' && !portalEnabled) ||
    (portalEnabled && (!wasLimited || existing.username !== username));
  if (requiresPassword || rawPassword) {
    const minimum = portalEnabled ? 8 : 6;
    if (rawPassword.length < minimum || Buffer.byteLength(rawPassword, 'utf8') > 72) {
      throw portalError(400, 'A senha deve possuir no mínimo ' + minimum + ' caracteres e até 72 bytes.');
    }
  }
  return { portalEnabled, username, rawPassword, replaceWithRandom: false };
}
