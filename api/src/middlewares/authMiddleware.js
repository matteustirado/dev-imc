import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { canAuthenticateStaff, limitedStaffRouteAllowed } from '../services/staffPortalPolicy.js';
import {
  hasRoleAccess,
  resolveAccessLevel,
  resolveConsumptionProfile,
  resolveEffectiveRole,
  resolveSystemTerminalProfile
} from '../utils/rbac.js';

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
  };
}

export function getPasswordVersion(passwordHash) {
  return crypto
    .createHash('sha256')
    .update(String(passwordHash || ''))
    .digest('hex')
    .slice(0, 16);
}

export function getTokenIssuedAtMs(decoded) {
  if (Number.isFinite(decoded?.iatMs)) return decoded.iatMs;
  if (Number.isFinite(decoded?.iat)) return decoded.iat * 1000;
  return null;
}

export const noStoreCache = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
};

export const requireAuth = async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) {
      console.error('[Auth Config Error] JWT_SECRET não configurado.');
      return res.status(500).json({ error: 'Erro de configuração de autenticação.' });
    }

    const token = req.cookies?.token;

    if (!token) {
      return res.status(401).json({ error: 'Acesso negado. Sessão não autenticada.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.scope && decoded.scope !== 'STAFF') {
      res.clearCookie('token', getAuthCookieOptions());
      return res.status(401).json({ error: 'Token incompatível com o painel interno.' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        username: true,
        name: true,
        role: true,
        unitId: true,
        isActive: true,
        password: true,
        staffProfile: {
          select: {
            sector: true,
            position: true,
            schedule: true
          }
        }
      }
    });

    if (!canAuthenticateStaff(user)) {
      res.clearCookie('token', getAuthCookieOptions());
      return res.status(401).json({ error: 'Usuário inativo ou sem permissão de acesso ao sistema.' });
    }

    const expectedPwv = getPasswordVersion(user.password);
    if (
      decoded.role !== user.role ||
      decoded.unitId !== user.unitId ||
      !decoded.pwv ||
      decoded.pwv !== expectedPwv
    ) {
      res.clearCookie('token', getAuthCookieOptions());
      return res.status(401).json({ error: 'Sessão revogada. Faça login novamente.' });
    }

    const tokenIssuedAtMs = getTokenIssuedAtMs(decoded);
    if (tokenIssuedAtMs !== null) {
      const latestShiftClose = await prisma.auditEvent.findFirst({
        where: {
          actorId: user.id,
          action: 'SHIFT_CLOSED'
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true }
      });

      if (latestShiftClose && tokenIssuedAtMs < latestShiftClose.createdAt.getTime()) {
        res.clearCookie('token', getAuthCookieOptions());
        return res.status(401).json({ error: 'Sessão encerrada após fechamento do caixa. Faça login novamente.' });
      }
    }

    const sector = user.staffProfile?.sector || null;
    const position = user.staffProfile?.position || null;
    const schedule = user.staffProfile?.schedule || null;
    const consumptionProfile = resolveConsumptionProfile(user.role, position);
    const systemTerminal = resolveSystemTerminalProfile(user.role, position, schedule);
    const effectiveRole = resolveEffectiveRole(user.role, position);

    req.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      effectiveRole,
      accessLevel: resolveAccessLevel(user.role, position),
      sector,
      position,
      schedule,
      consumptionStation: consumptionProfile.station,
      isBarChief: consumptionProfile.isBarChief,
      systemRelease: systemTerminal?.key || null,
      systemReleaseView: systemTerminal?.view || null,
      systemReleaseLabel: systemTerminal?.label || null,
      unitId: user.unitId,
      isActive: user.isActive,
      ...(user.role === 'NONE' ? { limitedPortalAccess: true } : {})
    };

    if (user.role === 'NONE' && !limitedStaffRouteAllowed(req.method, req.baseUrl + req.path)) {
      return res.status(403).json({ error: 'Permissão negada para esta ação.' });
    }
    next();
  } catch {
    res.clearCookie('token', getAuthCookieOptions());
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
};

export const requireRole = (allowedRoles) => {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return (req, res, next) => {
    if (!req.user || !hasRoleAccess(req.user, roles)) {
      return res.status(403).json({
        error: 'Permissão negada para esta ação.'
      });
    }
    next();
  };
};

export const requireRoles = (...allowedRoles) => requireRole(allowedRoles.flat());
