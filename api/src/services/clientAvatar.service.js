import { extractMediaKey, getMediaObject } from './storage.service.js';
import { detectAllowedImageMime, MAX_AVATAR_BYTES } from '../utils/fileSecurity.js';
import { hasRoleAccess } from '../utils/rbac.js';

const INLINE_AVATAR = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/i;
const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const STAFF_ROLES = ['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];
const TERMINAL_ROLES = ['SYSTEM_SELF_SERVICE', 'SYSTEM_JUKEBOX'];

function avatarMime(buffer) {
  const detected = detectAllowedImageMime(buffer);
  if (detected) return detected;
  const header = buffer.subarray(0, 6).toString('ascii');
  return header === 'GIF87a' || header === 'GIF89a' ? 'image/gif' : null;
}

function decodeInlineAvatar(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_AVATAR_BYTES * 4 / 3) + 64) return null;
  const match = INLINE_AVATAR.exec(value);
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_AVATAR_BYTES) return null;
  const mime = avatarMime(buffer);
  const claimedMime = match[1].toLowerCase() === 'jpg' ? 'image/jpeg' : 'image/' + match[1].toLowerCase();
  return mime === claimedMime ? { mime, buffer } : null;
}

export function encodePrivateClientAvatar(webpBuffer) {
  if (!Buffer.isBuffer(webpBuffer) || webpBuffer.length > MAX_AVATAR_BYTES || avatarMime(webpBuffer) !== 'image/webp') {
    throw { status: 422, code: 'INVALID_IMAGE', message: 'Avatar inválido.' };
  }
  return 'data:image/webp;base64,' + webpBuffer.toString('base64');
}

export function extractClientAvatarKey(value, unitId) {
  if (!unitId) return null;
  const key = extractMediaKey(value, unitId);
  return key?.startsWith('clients/') ? key : null;
}

export function clientAvatarAccess(user, unitId) {
  if (!user || !unitId || user.unitId !== unitId) return null;
  if (hasRoleAccess(user, STAFF_ROLES)) return { requireOpenCheckIn: false };
  if (hasRoleAccess(user, TERMINAL_ROLES)) return { requireOpenCheckIn: true };
  return null;
}

export function formatClientAvatarForStaff(value, unitId, clientId) {
  if (!value || !SAFE_ID.test(String(unitId || '')) || !SAFE_ID.test(String(clientId || ''))) return null;
  const key = extractMediaKey(value, unitId);
  if (!decodeInlineAvatar(value) && !key?.startsWith('clients/') && !key?.startsWith('team/')) return null;
  return '/api/media/client-avatar/' + encodeURIComponent(unitId) + '/' + encodeURIComponent(clientId);
}

async function boundedAvatarBytes(object) {
  const body = object?.Body;
  const size = Number(object?.ContentLength);
  if (!body || (Number.isFinite(size) && size > MAX_AVATAR_BYTES)) {
    body?.destroy?.();
    return null;
  }
  if (typeof body[Symbol.asyncIterator] === 'function') {
    let length = 0;
    const chunks = [];
    for await (const chunk of body) {
      const bytes = Buffer.from(chunk);
      length += bytes.length;
      if (length > MAX_AVATAR_BYTES) {
        body.destroy?.();
        return null;
      }
      chunks.push(bytes);
    }
    return Buffer.concat(chunks, length);
  }
  if (!Number.isFinite(size) || size <= 0 || typeof body.transformToByteArray !== 'function') return null;
  const bytes = Buffer.from(await body.transformToByteArray());
  return bytes.length <= MAX_AVATAR_BYTES ? bytes : null;
}

export async function readClientAvatar(client, readObject = getMediaObject) {
  if (!client?.unitId || !client.avatarUrl) return null;
  const inline = decodeInlineAvatar(client.avatarUrl);
  if (inline) return inline;
  const key = extractMediaKey(client.avatarUrl, client.unitId);
  if (!key?.startsWith('clients/') && !key?.startsWith('team/')) return null;
  try {
    const object = await readObject(key);
    const buffer = await boundedAvatarBytes(object);
    if (!buffer?.length) return null;
    const mime = avatarMime(buffer);
    return mime ? { mime, buffer } : null;
  } catch {
    return null;
  }
}

export async function formatClientAvatarForOwner(client, readObject = getMediaObject) {
  const avatar = await readClientAvatar(client, readObject);
  return avatar ? 'data:' + avatar.mime + ';base64,' + avatar.buffer.toString('base64') : null;
}
