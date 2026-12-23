import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { getAuthCookieOptions, getPasswordVersion } from '../middlewares/authMiddleware.js';
import { canAuthenticateStaff, staffCredential } from '../services/staffPortalPolicy.js';
import {
  isStaffPortalRole,
  resolveAccessLevel,
  resolveConsumptionProfile,
  resolveEffectiveRole,
  resolveSystemTerminalProfile
} from '../utils/rbac.js';

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('vortice_timing_guard_placeholder', 10);
const GENERIC_AUTH_ERROR = 'Usuário ou senha inválidos.';
const GENERIC_BADGE_ERROR = 'Crachá NFC inválido ou sem permissão de acesso.';
const BADGE_KEY_REGEX = /^[A-Z0-9:_-]{4,128}$/;

function getClientMeta(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || 'unknown',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180)
  };
}

function getBadgeFingerprint(badgeKey) {
  return crypto
    .createHash('sha256')
    .update(String(badgeKey || ''))
    .digest('hex')
    .slice(0, 12);
}

function safeExactMatch(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueStaffSession(req, res, user, auditAction, extraAuditDetails = {}) {
  const sector = user.staffProfile?.sector || null;
  const position = user.staffProfile?.position || null;
  const schedule = user.staffProfile?.schedule || null;
  const consumptionProfile = resolveConsumptionProfile(user.role, position);
  const systemTerminal = resolveSystemTerminalProfile(user.role, position, schedule);
  const effectiveRole = resolveEffectiveRole(user.role, position);

  const token = jwt.sign(
    {
      id: user.id,
      unitId: user.unitId,
      role: user.role,
      scope: 'STAFF',
      pwv: getPasswordVersion(user.password),
      iatMs: Date.now()
    },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.cookie('token', token, {
    ...getAuthCookieOptions(),
    maxAge: 12 * 60 * 60 * 1000
  });

  prisma.auditEvent
    .create({
      data: {
        unitId: user.unitId,
        actorId: user.id,
        action: auditAction,
        entityType: 'User',
        entityId: user.id,
        details: {
          ...extraAuditDetails,
          ...getClientMeta(req)
        }
      }
    })
    .catch(() => {});

  return res.json({
    message: 'Login realizado com sucesso',
    user: {
      id: user.id,
      name: user.name,
      nickname: user.staffProfile?.nickname || null,
      username: user.username,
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
      avatarBase64: user.staffProfile?.avatarBase64 || null
    }
  });
}

export const login = async (req, res) => {
  try {
    if (!process.env.JWT_SECRET) {
      console.error('[Auth Config Error] JWT_SECRET não configurado.');
      return res.status(500).json({ error: 'Erro de configuração de autenticação.' });
    }

    const rawUsername = String(req.body?.username || '').trim();
    const normalizedUsername = rawUsername.replace(/^@+/, '').toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (!normalizedUsername || !rawPassword) {
      return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    if (rawUsername.length > 100 || rawPassword.length > 200) {
      return res.status(401).json({ error: GENERIC_AUTH_ERROR });
    }

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: normalizedUsername },
          { username: rawUsername }
        ]
      },
      include: {
        staffProfile: {
          select: {
            nickname: true,
            sector: true,
            position: true,
            schedule: true,
            avatarBase64: true
          }
        }
      }
    });

    const hashToCompare = staffCredential(user) || DUMMY_PASSWORD_HASH;
    const isPasswordValid = await bcrypt.compare(rawPassword, hashToCompare);

    if (!canAuthenticateStaff(user) || !isPasswordValid) {
      if (user) {
        prisma.auditEvent
          .create({
            data: {
              unitId: user.unitId,
              actorId: user.id,
              action: 'AUTH_LOGIN_FAILED',
              entityType: 'User',
              entityId: user.id,
              details: {
                reason: !user.isActive
                  ? 'INACTIVE'
                  : !canAuthenticateStaff(user)
                    ? 'NO_SYSTEM_ACCESS'
                    : 'INVALID_PASSWORD',
                ...getClientMeta(req)
              }
            }
          })
          .catch(() => {});
      }

      return res.status(401).json({ error: GENERIC_AUTH_ERROR });
    }

    return issueStaffSession(req, res, user, 'AUTH_LOGIN');
  } catch (error) {
    console.error('[Auth Error]', error);
    return res.status(500).json({ error: 'Erro interno ao realizar login.' });
  }
};

export const badgeLogin = async (req, res) => {
  try {
    if (!process.env.JWT_SECRET) {
      console.error('[Auth Config Error] JWT_SECRET não configurado.');
      return res.status(500).json({ error: 'Erro de configuração de autenticação.' });
    }

    const rawBadge = String(req.body?.badgeKey || '').trim().toUpperCase();
    const compactBadge = rawBadge.replace(/:/g, '');

    if (!rawBadge) {
      return res.status(400).json({ error: 'Aproxime um crachá NFC válido para acessar.' });
    }

    await bcrypt.compare(rawBadge, DUMMY_PASSWORD_HASH);

    if (!BADGE_KEY_REGEX.test(rawBadge)) {
      return res.status(401).json({ error: GENERIC_BADGE_ERROR });
    }

    const candidates = compactBadge && compactBadge !== rawBadge
      ? [rawBadge, compactBadge]
      : [rawBadge];

    const user = await prisma.user.findFirst({
      where: {
        badgeKey: { in: candidates }
      },
      include: {
        staffProfile: {
          select: {
            nickname: true,
            sector: true,
            position: true,
            schedule: true,
            avatarBase64: true
          }
        }
      }
    });

    const storedBadge = String(user?.badgeKey || '').trim().toUpperCase();
    const storedCompact = storedBadge.replace(/:/g, '');
    const isExactMatch =
      Boolean(user && storedBadge) &&
      (safeExactMatch(rawBadge, storedBadge) || safeExactMatch(compactBadge, storedCompact));

    const badgeFingerprint = getBadgeFingerprint(compactBadge || rawBadge);

    if (!user || !isExactMatch || !user.isActive || !isStaffPortalRole(user.role)) {
      if (user) {
        prisma.auditEvent
          .create({
            data: {
              unitId: user.unitId,
              actorId: user.id,
              action: 'AUTH_BADGE_LOGIN_FAILED',
              entityType: 'User',
              entityId: user.id,
              details: {
                method: 'NFC_SSO',
                badgeFingerprint,
                reason: !user.isActive
                  ? 'INACTIVE'
                  : !isStaffPortalRole(user.role)
                    ? 'NO_SYSTEM_ACCESS'
                    : 'BADGE_MISMATCH',
                ...getClientMeta(req)
              }
            }
          })
          .catch(() => {});
      }

      return res.status(401).json({ error: GENERIC_BADGE_ERROR });
    }

    return issueStaffSession(req, res, user, 'AUTH_BADGE_LOGIN', {
      method: 'NFC_SSO',
      badgeFingerprint
    });
  } catch (error) {
    console.error('[Badge Auth Error]', error);
    return res.status(500).json({ error: 'Erro interno ao validar crachá NFC.' });
  }
};

export const me = async (req, res) => {
  try {
    const staffProfile = await prisma.staffProfile.findUnique({
      where: { userId: req.user.id },
      select: {
        nickname: true,
        sector: true,
        position: true,
        schedule: true,
        avatarBase64: true
      }
    });

    const sector = staffProfile?.sector || req.user.sector || null;
    const position = staffProfile?.position || req.user.position || null;
    const schedule = staffProfile?.schedule || req.user.schedule || null;
    const consumptionProfile = resolveConsumptionProfile(req.user.role, position);
    const systemTerminal = resolveSystemTerminalProfile(req.user.role, position, schedule);

    return res.json({
      user: {
        ...req.user,
        nickname: staffProfile?.nickname || null,
        sector,
        position,
        schedule,
        effectiveRole: resolveEffectiveRole(req.user.role, position),
        accessLevel: resolveAccessLevel(req.user.role, position),
        consumptionStation: consumptionProfile.station,
        isBarChief: consumptionProfile.isBarChief,
        systemRelease: systemTerminal?.key || null,
        systemReleaseView: systemTerminal?.view || null,
        systemReleaseLabel: systemTerminal?.label || null,
        avatarBase64: staffProfile?.avatarBase64 || null
      }
    });
  } catch (error) {
    console.error('[Auth Me Error]', error);
    return res.json({ user: req.user });
  }
};

export const logout = (req, res) => {
  const token = req.cookies?.token;

  if (token && process.env.JWT_SECRET) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.id && decoded?.unitId) {
        prisma.auditEvent
          .create({
            data: {
              unitId: decoded.unitId,
              actorId: decoded.id,
              action: 'AUTH_LOGOUT',
              entityType: 'User',
              entityId: decoded.id,
              details: getClientMeta(req)
            }
          })
          .catch(() => {});
      }
    } catch {
      return res.clearCookie('token', getAuthCookieOptions()).json({
        message: 'Logout realizado com sucesso.'
      });
    }
  }

  res.clearCookie('token', getAuthCookieOptions());
  return res.json({ message: 'Logout realizado com sucesso.' });
};
