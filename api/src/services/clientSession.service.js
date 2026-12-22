import crypto from 'node:crypto';
import { isStaffPortalRole } from '../utils/rbac.js';

export const CLIENT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_TOKEN = /^[a-f0-9]{64}$/;

export function clientSessionCookieName(production = process.env.NODE_ENV === 'production') {
  return production ? '__Host-vortice_portal' : 'vortice_portal_dev';
}

export function clientSessionCookieOptions(production = process.env.NODE_ENV === 'production') {
  return { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
}

export function sessionTokenHash(token) {
  if (!SESSION_TOKEN.test(String(token || ''))) return null;
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function clientCredentialVersion(password) {
  return crypto.createHash('sha256').update(String(password || '')).digest('hex');
}

export function isCurrentMirrorStaff(client, staff) {
  return Boolean(client?.mirrorStaffUserId && staff?.id === client.mirrorStaffUserId &&
    staff.unitId === client.unitId && staff.isActive && isStaffPortalRole(staff.role) && staff.password);
}

export async function resolveClientCredential(db, client) {
  if (!client) return null;
  if (client.mirrorStaffUserId) {
    const staff = await db.user.findUnique({
      where: { id: client.mirrorStaffUserId },
      select: { id: true, unitId: true, isActive: true, role: true, password: true }
    });
    return isCurrentMirrorStaff(client, staff) ? staff.password : null;
  }
  if (/@staff\.vortice\.local$|\+staff@vortice\.local$/i.test(String(client.email || ''))) return null;
  return client.password || null;
}

export async function createClientSession(db, client, credential, previousToken = null, now = new Date()) {
  if (!credential) throw new Error('Credencial de sessão inválida.');
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sessionTokenHash(token);
  const previousHash = sessionTokenHash(previousToken);
  const expiresAt = new Date(now.getTime() + CLIENT_SESSION_TTL_MS);
  await db.$transaction(async tx => {
    await tx.clientPortalSession.deleteMany({
      where: { clientId: client.id, expiresAt: { lte: now } }
    });
    if (previousHash) await tx.clientPortalSession.deleteMany({ where: { tokenHash: previousHash } });
    await tx.clientPortalSession.create({
      data: { clientId: client.id, tokenHash, credentialVersion: clientCredentialVersion(credential), expiresAt }
    });
  });
  return token;
}

export async function resolveClientSession(db, token, now = new Date()) {
  const tokenHash = sessionTokenHash(token);
  if (!tokenHash) return null;
  const session = await db.clientPortalSession.findUnique({
    where: { tokenHash },
    include: { client: true }
  });
  if (!session?.client || new Date(session.expiresAt) <= now) return null;
  const credential = await resolveClientCredential(db, session.client);
  if (!credential || session.credentialVersion !== clientCredentialVersion(credential)) return null;
  return { sessionId: session.id, client: session.client };
}

export async function revokeClientSession(db, token) {
  const tokenHash = sessionTokenHash(token);
  if (tokenHash) await db.clientPortalSession.deleteMany({ where: { tokenHash } });
}

export function portalWriteOriginAllowed({ method, origin, host, fetchSite, production }) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;
  if (!origin || origin === 'null' || !host || (fetchSite && fetchSite !== 'same-origin')) return false;
  try {
    const url = new URL(origin);
    return url.origin === origin && url.host.toLowerCase() === host.toLowerCase() &&
      (production ? url.protocol === 'https:' : ['http:', 'https:'].includes(url.protocol));
  } catch {
    return false;
  }
}
