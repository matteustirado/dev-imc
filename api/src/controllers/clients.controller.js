import { hasActiveBlock, activeBlockWhere, noActiveBlockWhere } from '../services/clientBlockValidity.service.js';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import prisma from '../config/db.js';
import { deleteMediaKey } from '../services/storage.service.js';
import { extractClientAvatarKey, formatClientAvatarForStaff } from '../services/clientAvatar.service.js';
import { getRioDateString } from '../utils/siteDefaults.js';

const USERNAME_REGEX = /^[a-z0-9._]{3,30}$/;
const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'vortice',
  'ipanema',
  'ipanemamensclub',
  'suporte',
  'support',
  'marketing',
  'recepcao',
  'reception',
  'staff',
  'equipe',
  'dev',
  'developer',
  'root',
  'system',
  'api',
  'public'
]);

function normalizeUsername(raw) {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sanitizeDigits(raw) {
  return String(raw || '').replace(/\D/g, '');
}

function isValidBrazilianCpf(rawCpf) {
  const digits = sanitizeDigits(rawCpf);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 1; i <= 9; i++) {
    sum += parseInt(digits.substring(i - 1, i), 10) * (11 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== parseInt(digits.substring(9, 10), 10)) return false;

  sum = 0;
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(digits.substring(i - 1, i), 10) * (12 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  return remainder === parseInt(digits.substring(10, 11), 10);
}

function formatCpfMask(digits) {
  if (!digits || digits.length !== 11) return null;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

function parseBirthDate(raw) {
  const clean = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const parsed = new Date(`${clean}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(clean)) {
      return { date: parsed, iso: clean };
    }
  }
  const brMatch = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (brMatch) {
    const iso = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    const parsed = new Date(`${iso}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso)) {
      return { date: parsed, iso };
    }
  }
  return null;
}

function isAtLeast18YearsOld(birthDateIso) {
  const todayIso = getRioDateString();
  const [by, bm, bd] = birthDateIso.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) {
    age -= 1;
  }
  return age >= 18 && age <= 120;
}

function generateTemporaryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

function formatClientSummary(client) {
  return {
    id: client.id,
    fullName: client.fullName,
    username: client.username,
    email: client.email,
    cpf: client.cpf || '',
    isForeigner: Boolean(client.isForeigner),
    birthDate: client.birthDate ? new Date(client.birthDate).toISOString().split('T')[0] : '',
    ddi: client.ddi || '+55',
    phone: client.phone || '',
    fullPhone: client.fullPhone || '',
    avatarUrl: formatClientAvatarForStaff(client.avatarUrl, client.unitId, client.id),
    isBlocked: hasActiveBlock(client),
    blockReason: hasActiveBlock(client) ? client.blockReason || '' : '',
    blockExpiresAt: hasActiveBlock(client) ? client.blockExpiresAt : null,
    blockedAt: client.blockedAt || null,
    blockedBy: client.blockedBy
      ? { id: client.blockedBy.id, name: client.blockedBy.name }
      : null,
    lastLoginAt: client.lastLoginAt || null,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
    counts: {
      vouchers: client._count?.voucherClaims ?? 0,
      checkIns: client._count?.checkIns ?? 0
    }
  };
}

export const getClients = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawSearch = String(req.query.search || '').trim();
    const rawFilter = String(req.query.filter || 'ALL').trim().toUpperCase();

    const now = new Date();
    const where = {
      unitId,
      ...(rawFilter === 'ACTIVE' ? { AND: [noActiveBlockWhere(now)] } : {}),
      ...(rawFilter === 'BLOCKED' ? { AND: [activeBlockWhere(now)] } : {}),
      ...(rawFilter === 'FOREIGNER' ? { isForeigner: true } : {}),
      ...(rawSearch
        ? {
            OR: [
              { fullName: { contains: rawSearch } },
              { username: { contains: rawSearch.replace(/^@+/, '') } },
              { email: { contains: rawSearch } },
              { cpf: { contains: rawSearch } },
              { fullPhone: { contains: rawSearch } }
            ]
          }
        : {})
    };

    const [clients, totalCount, blockedCount, foreignerCount, archivedCount] = await Promise.all([
      prisma.clientAccount.findMany({
        where,
        include: {
          blockedBy: { select: { id: true, name: true } },
          _count: {
            select: {
              voucherClaims: true,
              checkIns: true
            }
          }
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 300
      }),
      prisma.clientAccount.count({ where: { unitId } }),
      prisma.clientAccount.count({ where: { unitId, ...activeBlockWhere(now) } }),
      prisma.clientAccount.count({ where: { unitId, isForeigner: true } }),
      prisma.archivedClientAccount.count({ where: { unitId } })
    ]);

    return res.json({
      clients: clients.map(formatClientSummary),
      counts: {
        ALL: totalCount,
        ACTIVE: Math.max(0, totalCount - blockedCount),
        BLOCKED: blockedCount,
        FOREIGNER: foreignerCount,
        ARCHIVED: archivedCount
      }
    });
  } catch (error) {
    console.error('[Clients List Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar clientes.' });
  }
};

export const getClientDetail = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const client = await prisma.clientAccount.findFirst({
      where: { id, unitId },
      include: {
        blockedBy: { select: { id: true, name: true } },
        voucherClaims: {
          orderBy: [{ eventDate: 'desc' }, { issuedAt: 'desc' }],
          take: 25
        },
        checkIns: {
          orderBy: { createdAt: 'desc' },
          take: 25,
          select: {
            id: true,
            comandaCode: true,
            status: true,
            type: true,
            entryPrice: true,
            entryDiscount: true,
            createdAt: true,
            checkoutAt: true
          }
        },
        _count: {
          select: {
            voucherClaims: true,
            checkIns: true
          }
        }
      }
    });

    if (!client) {
      return res.status(404).json({ error: 'Cliente não encontrado nesta unidade.' });
    }

    return res.json({
      client: {
        ...formatClientSummary(client),
        vouchers: client.voucherClaims.map((claim) => ({
          id: claim.id,
          code: claim.code,
          status: claim.status,
          eventDate: new Date(claim.eventDate).toISOString().split('T')[0],
          title: claim.snapshot?.title?.pt || claim.snapshot?.shortTitle?.pt || 'Cupom',
          discountLabel: claim.snapshot?.discountLabel?.pt || '',
          issuedAt: claim.issuedAt,
          usedAt: claim.usedAt
        })),
        checkIns: client.checkIns.map((ci) => ({
          id: ci.id,
          comandaCode: ci.comandaCode,
          status: ci.status,
          type: ci.type,
          entryPrice: parseFloat(ci.entryPrice || 0),
          entryDiscount: ci.entryDiscount ? parseFloat(ci.entryDiscount) : 0,
          createdAt: ci.createdAt,
          checkoutAt: ci.checkoutAt
        }))
      }
    });
  } catch (error) {
    console.error('[Client Detail Error]', error);
    return res.status(500).json({ error: 'Erro interno ao carregar detalhes do cliente.' });
  }
};

export const updateClientCriticalData = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const body = req.body || {};

    const existing = await prisma.clientAccount.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const fullName = String(body.fullName ?? existing.fullName).trim().slice(0, 140);
    const username = normalizeUsername(body.username ?? existing.username);
    const email = normalizeEmail(body.email ?? existing.email).slice(0, 160);
    const isForeigner =
      body.isForeigner !== undefined ? Boolean(body.isForeigner) : Boolean(existing.isForeigner);
    const ddi = String(body.ddi ?? existing.ddi ?? '+55').trim().slice(0, 12) || '+55';
    const phone = String(body.phone ?? existing.phone ?? '').trim().slice(0, 32);
    const fullPhone = `${ddi} ${phone}`.trim().slice(0, 48);

    if (fullName.length < 3) {
      return res.status(400).json({ error: 'O nome completo deve ter pelo menos 3 caracteres.' });
    }

    if (!USERNAME_REGEX.test(username) || RESERVED_USERNAMES.has(username)) {
      return res.status(400).json({
        error: 'O @username deve ter entre 3 e 30 caracteres (letras, números, ponto ou underline).'
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
    }

    if (sanitizeDigits(phone).length < 6) {
      return res.status(400).json({ error: 'Informe um telefone de contato válido.' });
    }

    const existingBirthIso = new Date(existing.birthDate).toISOString().split('T')[0];
    const parsedBirth = parseBirthDate(body.birthDate ?? existingBirthIso);
    if (!parsedBirth) {
      return res.status(400).json({ error: 'Informe uma data de nascimento válida.' });
    }
    if (!isAtLeast18YearsOld(parsedBirth.iso)) {
      return res.status(400).json({ error: 'A data de nascimento deve corresponder a um cliente maior de 18 anos.' });
    }

    let formattedCpf = null;
    const rawCpf = body.cpf !== undefined ? body.cpf : existing.cpf;
    const cpfDigits = sanitizeDigits(rawCpf);

    if (!isForeigner) {
      if (!isValidBrazilianCpf(cpfDigits)) {
        return res.status(400).json({ error: 'CPF inválido ou obrigatório para clientes brasileiros.' });
      }
      formattedCpf = formatCpfMask(cpfDigits);
    } else if (cpfDigits.length > 0) {
      if (!isValidBrazilianCpf(cpfDigits)) {
        return res.status(400).json({ error: 'O CPF informado é inválido.' });
      }
      formattedCpf = formatCpfMask(cpfDigits);
    }

    const [takenUsername, takenStaffUsername, takenEmail, takenCpf] = await Promise.all([
      username !== existing.username
        ? prisma.clientAccount.findFirst({ where: { username, id: { not: existing.id } }, select: { id: true } })
        : Promise.resolve(null),
      username !== existing.username
        ? prisma.user.findUnique({ where: { username }, select: { id: true } })
        : Promise.resolve(null),
      email !== existing.email
        ? prisma.clientAccount.findFirst({ where: { email, id: { not: existing.id } }, select: { id: true } })
        : Promise.resolve(null),
      formattedCpf && formattedCpf !== existing.cpf
        ? prisma.clientAccount.findFirst({ where: { cpf: formattedCpf, id: { not: existing.id } }, select: { id: true } })
        : Promise.resolve(null)
    ]);

    if (takenUsername || takenStaffUsername) {
      return res.status(409).json({
        error: takenStaffUsername
          ? 'Este @username já está em uso por um colaborador no Vórtice.'
          : 'Este @username já está em uso por outro cliente.'
      });
    }
    if (takenEmail) {
      return res.status(409).json({ error: 'Este e-mail já está cadastrado em outra conta.' });
    }
    if (takenCpf) {
      return res.status(409).json({ error: 'Este CPF já pertence a outra conta cadastrada.' });
    }

    if (existing.mirrorStaffUserId && username !== existing.username) {
      return res.status(403).json({ error: 'Altere o usuário do colaborador na gestão de equipe.' });
    }
    const changedFields = [];
    if (fullName !== existing.fullName) changedFields.push('fullName');
    if (username !== existing.username) changedFields.push('username');
    if (email !== existing.email) changedFields.push('email');
    if ((formattedCpf || null) !== (existing.cpf || null)) changedFields.push('cpf');
    if (isForeigner !== existing.isForeigner) changedFields.push('isForeigner');
    if (parsedBirth.iso !== existingBirthIso) changedFields.push('birthDate');
    if (fullPhone !== existing.fullPhone) changedFields.push('phone');

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.clientAccount.update({
        where: { id: existing.id },
        data: {
          fullName,
          username,
          email,
          cpf: formattedCpf,
          isForeigner,
          birthDate: parsedBirth.date,
          ddi,
          phone,
          fullPhone
        },
        include: {
          blockedBy: { select: { id: true, name: true } },
          _count: {
            select: {
              voucherClaims: true,
              checkIns: true
            }
          }
        }
      });



      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'CLIENT_ACCOUNT_UPDATED',
          entityType: 'ClientAccount',
          entityId: record.id,
          details: {
            changedFields,
            previous: {
              fullName: existing.fullName,
              username: existing.username,
              email: existing.email,
              cpf: existing.cpf,
              birthDate: existingBirthIso,
              isForeigner: existing.isForeigner
            },
            next: {
              fullName: record.fullName,
              username: record.username,
              email: record.email,
              cpf: record.cpf,
              birthDate: parsedBirth.iso,
              isForeigner: record.isForeigner
            }
          }
        }
      });

      return record;
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId, clientId: updated.id });
    }

    return res.json({
      success: true,
      client: formatClientSummary(updated)
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Já existe outro cliente com este @username, e-mail ou CPF.' });
    }
    console.error('[Client Update Error]', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar dados do cliente.' });
  }
};

export const resetClientPassword = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const customPassword = String(req.body?.newPassword || '').trim();

    if (customPassword && (customPassword.length < 6 || customPassword.length > 100)) {
      return res.status(400).json({ error: 'A nova senha deve possuir entre 6 e 100 caracteres.' });
    }

    const existing = await prisma.clientAccount.findFirst({
      where: { id, unitId },
      select: { id: true, username: true, fullName: true, mirrorStaffUserId: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    if (existing.mirrorStaffUserId) {
      return res.status(403).json({ error: 'Altere a senha do colaborador na gestão da equipe.' });
    }
    const plainPassword = customPassword || generateTemporaryPassword();
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    await prisma.$transaction(async (tx) => {
      await tx.clientAccount.update({
        where: { id: existing.id },
        data: {
          password: hashedPassword,
          passwordChangedAt: new Date()
        }
      });

      await tx.clientPortalSession.deleteMany({ where: { clientId: existing.id } });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'CLIENT_PASSWORD_RESET',
          entityType: 'ClientAccount',
          entityId: existing.id,
          details: {
            username: existing.username,
            mode: customPassword ? 'MANUAL' : 'GENERATED'
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId, clientId: existing.id });
    }

    return res.json({
      success: true,
      temporaryPassword: plainPassword
    });
  } catch (error) {
    console.error('[Client Password Reset Error]', error);
    return res.status(500).json({ error: 'Erro interno ao redefinir senha do cliente.' });
  }
};

export const toggleClientBlock = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim().slice(0, 500) || null;

    const existing = await prisma.clientAccount.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const nextBlocked =
      req.body?.isBlocked !== undefined ? Boolean(req.body.isBlocked) : !hasActiveBlock(existing);

    const updated = await prisma.$transaction(async (tx) => {
      const record = await tx.clientAccount.update({
        where: { id: existing.id },
        data: {
          isBlocked: nextBlocked,
          blockExpiresAt: null,
          blockReason: nextBlocked ? reason : null,
          blockedAt: nextBlocked ? new Date() : null,
          blockedById: nextBlocked ? actor.id : null
        },
        include: {
          blockedBy: { select: { id: true, name: true } },
          _count: {
            select: {
              voucherClaims: true,
              checkIns: true
            }
          }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: nextBlocked ? 'CLIENT_ACCOUNT_BLOCKED' : 'CLIENT_ACCOUNT_UNBLOCKED',
          entityType: 'ClientAccount',
          entityId: record.id,
          details: {
            username: record.username,
            reason: nextBlocked ? reason : null
          }
        }
      });

      return record;
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId, clientId: updated.id });
    }

    return res.json({
      success: true,
      client: formatClientSummary(updated)
    });
  } catch (error) {
    console.error('[Client Block Toggle Error]', error);
    return res.status(500).json({ error: 'Erro interno ao alterar bloqueio do cliente.' });
  }
};

export const deleteClientAccountByStaff = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim().slice(0, 500) || 'Exclusão realizada pela equipe no Vórtice.';

    const existing = await prisma.clientAccount.findFirst({
      where: { id, unitId },
      include: {
        voucherClaims: {
          select: { id: true, issuedCouponId: true, status: true }
        },
        _count: {
          select: { checkIns: true }
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }

    const avatarKeyToDelete = extractClientAvatarKey(existing.avatarUrl, unitId);
    const activeIssuedCouponIds = existing.voucherClaims
      .filter((c) => c.status === 'ACTIVE' && c.issuedCouponId)
      .map((c) => c.issuedCouponId);

    await prisma.$transaction(async (tx) => {
      await tx.archivedClientAccount.create({
        data: {
          originalClientId: existing.id,
          unitId: existing.unitId,
          fullName: existing.fullName,
          username: existing.username,
          email: existing.email,
          cpf: existing.cpf,
          isForeigner: existing.isForeigner,
          birthDate: existing.birthDate,
          ddi: existing.ddi,
          phone: existing.phone,
          fullPhone: existing.fullPhone,
          deletedBy: 'STAFF',
          deletedByUserId: actor.id,
          reason,
          metadata: {
            wasBlocked: hasActiveBlock(existing),
            blockReason: existing.blockReason || null,
            voucherClaimsCount: existing.voucherClaims.length,
            checkInsCount: existing._count?.checkIns ?? 0
          },
          originalCreatedAt: existing.createdAt
        }
      });

      if (activeIssuedCouponIds.length > 0) {
        await tx.coupon.updateMany({
          where: { id: { in: activeIssuedCouponIds }, isUsed: false },
          data: { isActive: false }
        });
      }

      await tx.clientAccount.delete({
        where: { id: existing.id }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'CLIENT_ACCOUNT_DELETED',
          entityType: 'ClientAccount',
          entityId: existing.id,
          details: {
            fullName: existing.fullName,
            username: existing.username,
            email: existing.email,
            reason
          }
        }
      });
    });

    if (avatarKeyToDelete) {
      await deleteMediaKey(avatarKeyToDelete);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId, clientId: existing.id, deleted: true });
    }

    return res.json({
      success: true,
      archived: true,
      message: 'Conta arquivada e credenciais liberadas com sucesso.'
    });
  } catch (error) {
    console.error('[Client Delete Staff Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir conta do cliente.' });
  }
};
