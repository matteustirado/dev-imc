import { hasActiveBlock } from '../services/clientBlockValidity.service.js';
import prisma from '../config/db.js';
import {
  CLIENT_SESSION_TTL_MS,
  clientSessionCookieName,
  clientSessionCookieOptions,
  createClientSession,
  portalWriteOriginAllowed,
  resolveClientSession,
  revokeClientSession
} from '../services/clientSession.service.js';

function readClientToken(req) {
  return req.cookies?.[clientSessionCookieName()] || null;
}

function unauthorized(res) {
  res.clearCookie(clientSessionCookieName(), clientSessionCookieOptions());
  return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Sessão inválida ou expirada.', details: {} });
}

export const requirePortalWriteOrigin = (req, res, next) => {
  if (portalWriteOriginAllowed({
    method: req.method,
    origin: req.get('Origin'),
    host: req.get('Host'),
    fetchSite: req.get('Sec-Fetch-Site'),
    production: process.env.NODE_ENV === 'production'
  })) return next();
  return res.status(403).json({ code: 'ORIGIN_NOT_ALLOWED', message: 'Origem não autorizada.', details: {} });
};

export async function issueClientSession(req, res, client, credential) {
  const token = await createClientSession(prisma, client, credential, readClientToken(req));
  res.cookie(clientSessionCookieName(), token, { ...clientSessionCookieOptions(), maxAge: CLIENT_SESSION_TTL_MS });
}

export async function logoutClientSession(req, res) {
  try {
    await revokeClientSession(prisma, readClientToken(req));
    res.clearCookie(clientSessionCookieName(), clientSessionCookieOptions());
    return res.sendStatus(204);
  } catch {
    return res.status(503).json({ code: 'INTERNAL_ERROR', message: 'Não foi possível encerrar a sessão. Tente novamente.', details: {} });
  }
}

export const requireClientAuth = (req, res, next) => requirePortalWriteOrigin(req, res, async () => {
  try {
    const session = await resolveClientSession(prisma, readClientToken(req));
    if (!session) return unauthorized(res);
    const client = session.client;
    const expectedAccount = req.get('X-Portal-Account');
    if (expectedAccount && expectedAccount !== client.id) {
      return res.status(409).json({
        code: 'SESSION_ACCOUNT_CHANGED',
        message: 'A conta ativa neste navegador mudou. Entre novamente.',
        details: {}
      });
    }
    if (hasActiveBlock(client)) {
      await revokeClientSession(prisma, readClientToken(req));
      res.clearCookie(clientSessionCookieName(), clientSessionCookieOptions());
      return res.status(403).json({
        code: 'ACCOUNT_BLOCKED',
        message: 'Sua conta está bloqueada. Procure a recepção para regularizar.',
        details: { reason: client.blockReason || null }
      });
    }
    req.client = {
      id: client.id,
      unitId: client.unitId,
      mirrorStaffUserId: client.mirrorStaffUserId,
      role: 'CLIENT',
      accessLevel: 0,
      fullName: client.fullName,
      username: client.username,
      email: client.email,
      cpf: client.cpf,
      isForeigner: client.isForeigner,
      birthDate: client.birthDate,
      ddi: client.ddi,
      phone: client.phone,
      fullPhone: client.fullPhone,
      avatarUrl: client.avatarUrl,
      createdAt: client.createdAt
    };
    return next();
  } catch {
    return res.status(503).json({ code: 'INTERNAL_ERROR', message: 'Não foi possível validar a sessão.', details: {} });
  }
});

export const optionalClientAuth = (req, res, next) =>
  readClientToken(req) || req.get('Authorization') ? requireClientAuth(req, res, next) : next();
