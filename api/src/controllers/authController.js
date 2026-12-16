import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { getAuthCookieOptions, getPasswordVersion } from '../middlewares/authMiddleware.js';
import {
  isStaffPortalRole,
  resolveAccessLevel,
  resolveConsumptionProfile,
  resolveEffectiveRole
} from '../utils/rbac.js';

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('vortice_timing_guard_placeholder', 10);
const GENERIC_AUTH_ERROR = 'Usuário ou senha inválidos.';

function getClientMeta(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || 'unknown',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180)
  };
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
            position: true,
            avatarBase64: true
          }
        }
      }
    });

    const hashToCompare = user?.password || DUMMY_PASSWORD_HASH;
    const isPasswordValid = await bcrypt.compare(rawPassword, hashToCompare);

    if (!user || !user.isActive || !isStaffPortalRole(user.role) || !isPasswordValid) {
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
                  : !isStaffPortalRole(user.role)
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

    const position = user.staffProfile?.position || null;
    const consumptionProfile = resolveConsumptionProfile(user.role, position);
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
          action: 'AUTH_LOGIN',
          entityType: 'User',
          entityId: user.id,
          details: getClientMeta(req)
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
        accessLevel: resolveAccessLevel(user.role),
        position,
        consumptionStation: consumptionProfile.station,
        isBarChief: consumptionProfile.isBarChief,
        unitId: user.unitId,
        avatarBase64: user.staffProfile?.avatarBase64 || null
      }
    });
  } catch (error) {
    console.error('[Auth Error]', error);
    return res.status(500).json({ error: 'Erro interno ao realizar login.' });
  }
};

export const me = async (req, res) => {
  try {
    const staffProfile = await prisma.staffProfile.findUnique({
      where: { userId: req.user.id },
      select: {
        nickname: true,
        position: true,
        avatarBase64: true
      }
    });

    const position = staffProfile?.position || req.user.position || null;
    const consumptionProfile = resolveConsumptionProfile(req.user.role, position);

    return res.json({
      user: {
        ...req.user,
        nickname: staffProfile?.nickname || null,
        position,
        effectiveRole: resolveEffectiveRole(req.user.role, position),
        accessLevel: resolveAccessLevel(req.user.role),
        consumptionStation: consumptionProfile.station,
        isBarChief: consumptionProfile.isBarChief,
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
      // Token expirado ou inválido já será limpo abaixo
    }
  }

  res.clearCookie('token', getAuthCookieOptions());
  return res.json({ message: 'Logout realizado com sucesso.' });
};
