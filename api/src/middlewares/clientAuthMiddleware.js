import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import { getPasswordVersion } from './authMiddleware.js';

export const CLIENT_JWT_SCOPE = 'CLIENT_PORTAL';

export function signClientToken(client) {
  return jwt.sign(
    {
      id: client.id,
      unitId: client.unitId,
      role: 'CLIENT',
      scope: CLIENT_JWT_SCOPE,
      pwv: getPasswordVersion(client.password),
      iatMs: Date.now()
    },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );
}

export const requireClientAuth = async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) {
      console.error('[Client Auth Config Error] JWT_SECRET não configurado.');
      return res.status(500).json({
        code: 'INTERNAL_ERROR',
        message: 'Erro de configuração de autenticação.',
        details: {}
      });
    }

    const authHeader = String(req.headers.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match ? match[1].trim() : null;

    if (!token) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Sessão não autenticada.',
        details: {}
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.scope !== CLIENT_JWT_SCOPE || decoded.role !== 'CLIENT' || !decoded.id) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Token inválido para esta área.',
        details: {}
      });
    }

    const client = await prisma.clientAccount.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        unitId: true,
        fullName: true,
        username: true,
        email: true,
        cpf: true,
        isForeigner: true,
        birthDate: true,
        ddi: true,
        phone: true,
        fullPhone: true,
        avatarUrl: true,
        ...blockFields,
        blockReason: true,
        password: true,
        createdAt: true
      }
    });

    if (!client) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Conta não encontrada ou removida.',
        details: {}
      });
    }

    const expectedPwv = getPasswordVersion(client.password);
    if (!decoded.pwv || decoded.pwv !== expectedPwv) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Sessão expirada após alteração de senha. Faça login novamente.',
        details: {}
      });
    }

    if (hasActiveBlock(client)) {
      return res.status(403).json({
        code: 'ACCOUNT_BLOCKED',
        message: 'Sua conta está bloqueada. Procure a recepção para regularizar.',
        details: {
          reason: client.blockReason || null
        }
      });
    }

    req.client = {
      id: client.id,
      unitId: client.unitId,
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

    next();
  } catch {
    return res.status(401).json({
      code: 'UNAUTHORIZED',
      message: 'Sessão inválida ou expirada.',
      details: {}
    });
  }
};