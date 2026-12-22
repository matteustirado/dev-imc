import { hasActiveBlock, blockFields } from '../services/clientBlockValidity.service.js';
import crypto from 'crypto';
import bcrypt from 'bcrypt';
import prisma from '../config/db.js';
import { issueClientSession } from '../middlewares/clientAuthMiddleware.js';
import { clientSessionCookieName, clientSessionCookieOptions, isCurrentMirrorStaff, resolveClientCredential } from '../services/clientSession.service.js';
import { isStaffPortalRole } from '../utils/rbac.js';
import { resolvePublicUnitId } from './publicSite.controller.js';
import { processAvatarBufferToWebp } from '../utils/fileSecurity.js';
import { deleteMediaKey } from '../services/storage.service.js';
import {
  encodePrivateClientAvatar,
  extractClientAvatarKey,
  formatClientAvatarForOwner
} from '../services/clientAvatar.service.js';
import {
  getRioDateString,
  formatRioIsoTimestamp,
  formatCouponForPublicSite,
  extractCouponJsWeekdays,
  extractCouponSpecificDates
} from '../utils/siteDefaults.js';
import {
  NUM_TO_WEEKDAY,
  formatMinutesToTime,
  checkVoucherEligibility,
  evaluateClientCriteria,
  calculateVoucherEffect
} from '../services/voucherEngine.service.js';

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('vortice_client_timing_guard_placeholder', 10);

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

function parseIsoBirthDate(raw) {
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

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().split('T')[0];
}

function getJsWeekdayFromIsoDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

async function formatClientForSite(client) {
  return {
    id: client.id,
    role: 'CLIENT',
    accessLevel: 0,
    fullName: client.fullName,
    username: client.username,
    email: client.email,
    cpf: client.cpf || null,
    isForeigner: Boolean(client.isForeigner),
    birthDate: client.birthDate ? new Date(client.birthDate).toISOString().split('T')[0] : null,
    ddi: client.ddi || '+55',
    phone: client.phone || '',
    fullPhone: client.fullPhone || '',
    avatarUrl: await formatClientAvatarForOwner(client),
    createdAt: formatRioIsoTimestamp(client.createdAt)
  };
}

function formatClaimForSite(claim, client) {
  const snap = claim.snapshot || {};
  return {
    id: claim.id,
    campaignId: claim.campaignCouponId,
    code: claim.code,
    eventDate: new Date(claim.eventDate).toISOString().split('T')[0],
    status: claim.status,
    visitorName: client.fullName,
    username: client.username,
    badge: snap.badge || { pt: 'Convite', en: 'Invite', es: 'Invitación' },
    shortTitle: snap.shortTitle || { pt: 'Especial', en: 'Special', es: 'Especial' },
    title: snap.title || { pt: 'Convite Nominal', en: 'Nominal Invite', es: 'Invitación Nominal' },
    discountLabel: snap.discountLabel || { pt: 'Benefício', en: 'Benefit', es: 'Beneficio' },
    rules: snap.rules || { pt: '', en: '', es: '' },
    issuedAt: formatRioIsoTimestamp(claim.issuedAt)
  };
}

async function resolveUniqueMirrorEmail(staffUser, normalizedUsername) {
  const candidates = [];
  const primary = normalizeEmail(staffUser.email);
  if (primary && isValidEmail(primary)) candidates.push(primary);
  candidates.push(`${normalizedUsername}@staff.vortice.local`);
  candidates.push(`${normalizedUsername}+staff@vortice.local`);

  for (const candidate of candidates) {
    const taken = await prisma.clientAccount.findUnique({
      where: { email: candidate },
      select: { id: true }
    });
    if (!taken) return candidate;
  }

  return `${normalizedUsername}.${crypto.randomBytes(3).toString('hex')}@staff.vortice.local`;
}

async function ensureMirrorClientForStaffUser(staffUser) {
  const normalizedUsername = normalizeUsername(staffUser.username);
  const staffProfile = staffUser.staffProfile || {};
  const existing = await prisma.clientAccount.findUnique({
    where: { mirrorStaffUserId: staffUser.id }
  });

  if (existing) {
    if (!isCurrentMirrorStaff(existing, staffUser)) {
      throw { status: 403, code: 'ACCOUNT_BLOCKED', message: 'Conta de colaborador indisponível.' };
    }
    return prisma.clientAccount.update({
      where: { id: existing.id },
      data: {
        username: normalizedUsername,
        fullName: staffUser.name || existing.fullName,
        lastLoginAt: new Date()
      }
    });
  }

  const usernameConflict = await prisma.clientAccount.findUnique({
    where: { username: normalizedUsername }, select: { id: true }
  });
  if (usernameConflict) {
    throw { status: 409, code: 'ACCOUNT_CONFLICT', message: 'A conta precisa ser vinculada pela gerência.' };
  }

  const safeEmail = await resolveUniqueMirrorEmail(staffUser, normalizedUsername);
  const unitId = staffUser.unitId || (await resolvePublicUnitId());

  let safeCpf = null;
  if (staffProfile.cpf) {
    const digits = sanitizeDigits(staffProfile.cpf);
    if (isValidBrazilianCpf(digits)) {
      const masked = formatCpfMask(digits);
      const cpfTaken = await prisma.clientAccount.findUnique({
        where: { cpf: masked },
        select: { id: true }
      });
      if (!cpfTaken) {
        safeCpf = masked;
      }
    }
  }

  const birthDate = staffProfile.birthDate
    ? new Date(staffProfile.birthDate)
    : new Date('1990-01-01T00:00:00.000Z');
  const phone = String(staffProfile.whatsapp || '').trim() || '00000000000';
  const fullPhone = `+55 ${phone}`.trim();

  return prisma.clientAccount.create({
    data: {
      unitId,
      fullName: staffUser.name || normalizedUsername,
      username: normalizedUsername,
      email: safeEmail,
      mirrorStaffUserId: staffUser.id,
      password: await bcrypt.hash(crypto.randomBytes(48).toString('hex'), 10),
      cpf: safeCpf,
      isForeigner: !safeCpf,
      birthDate,
      ddi: '+55',
      phone,
      fullPhone,
      avatarUrl: staffProfile.avatarBase64 || null,
      lastLoginAt: new Date()
    }
  });
}

export const checkUsernameAvailability = async (req, res) => {
  try {
    const username = normalizeUsername(req.query.username);

    if (!USERNAME_REGEX.test(username)) {
      return res.json({
        available: false,
        username,
        reason: 'INVALID_FORMAT'
      });
    }

    if (RESERVED_USERNAMES.has(username)) {
      return res.json({
        available: false,
        username,
        reason: 'RESERVED'
      });
    }

    const [existingClient, existingStaff] = await Promise.all([
      prisma.clientAccount.findUnique({
        where: { username },
        select: { id: true }
      }),
      prisma.user.findUnique({
        where: { username },
        select: { id: true }
      })
    ]);

    return res.json({
      available: !existingClient && !existingStaff,
      username
    });
  } catch (error) {
    console.error('[Client Check Username Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao verificar disponibilidade do @username.',
      details: {}
    });
  }
};

export const registerClient = async (req, res) => {
  try {
    const unitId = await resolvePublicUnitId();
    if (!unitId) {
      return res.status(503).json({
        code: 'UNIT_UNAVAILABLE',
        message: 'Serviço temporariamente indisponível.',
        details: {}
      });
    }

    const body = req.body || {};
    const fullName = String(body.fullName || '').trim().slice(0, 140);
    const username = normalizeUsername(body.username);
    const email = normalizeEmail(body.email).slice(0, 160);
    const password = String(body.password || '');
    const isForeigner = Boolean(body.isForeigner);
    const parsedBirth = parseIsoBirthDate(body.birthDate);
    const ddi = String(body.ddi || '+55').trim().slice(0, 12) || '+55';
    const phone = String(body.phone || '').trim().slice(0, 32);
    const fullPhone = String(body.fullPhone || `${ddi} ${phone}`).trim().slice(0, 48);

    if (fullName.length < 3) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe seu nome completo.',
        details: { field: 'fullName' }
      });
    }

    if (!USERNAME_REGEX.test(username) || RESERVED_USERNAMES.has(username)) {
      return res.status(400).json({
        code: 'INVALID_USERNAME',
        message: 'O @username deve ter entre 3 e 30 caracteres (letras, números, ponto ou underline).',
        details: { field: 'username' }
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        code: 'INVALID_EMAIL',
        message: 'Informe um e-mail válido.',
        details: { field: 'email' }
      });
    }

    if (password.length < 6 || password.length > 200) {
      return res.status(400).json({
        code: 'WEAK_PASSWORD',
        message: 'A senha deve conter pelo menos 6 caracteres.',
        details: { field: 'password' }
      });
    }

    if (!parsedBirth) {
      return res.status(400).json({
        code: 'INVALID_BIRTH_DATE',
        message: 'Informe uma data de nascimento válida.',
        details: { field: 'birthDate' }
      });
    }

    if (!isAtLeast18YearsOld(parsedBirth.iso)) {
      return res.status(403).json({
        code: 'UNDERAGE_NOT_ALLOWED',
        message: 'Cadastro permitido exclusivamente para maiores de 18 anos.',
        details: { field: 'birthDate' }
      });
    }

    let formattedCpf = null;
    if (!isForeigner) {
      const cpfDigits = sanitizeDigits(body.cpf);
      if (!isValidBrazilianCpf(cpfDigits)) {
        return res.status(400).json({
          code: 'INVALID_CPF',
          message: 'Informe um CPF válido.',
          details: { field: 'cpf' }
        });
      }
      formattedCpf = formatCpfMask(cpfDigits);
    } else if (body.cpf && sanitizeDigits(body.cpf).length > 0) {
      const cpfDigits = sanitizeDigits(body.cpf);
      if (!isValidBrazilianCpf(cpfDigits)) {
        return res.status(400).json({
          code: 'INVALID_CPF',
          message: 'O CPF informado é inválido.',
          details: { field: 'cpf' }
        });
      }
      formattedCpf = formatCpfMask(cpfDigits);
    }

    if (sanitizeDigits(phone).length < 6) {
      return res.status(400).json({
        code: 'INVALID_PHONE',
        message: 'Informe um telefone de contato válido.',
        details: { field: 'phone' }
      });
    }

    const [byUsername, byStaffUsername, byEmail, byCpf] = await Promise.all([
      prisma.clientAccount.findUnique({ where: { username }, select: { id: true } }),
      prisma.user.findUnique({ where: { username }, select: { id: true } }),
      prisma.clientAccount.findUnique({ where: { email }, select: { id: true } }),
      formattedCpf
        ? prisma.clientAccount.findUnique({ where: { cpf: formattedCpf }, select: { id: true } })
        : Promise.resolve(null)
    ]);

    if (byUsername || byStaffUsername) {
      return res.status(409).json({
        code: 'USERNAME_TAKEN',
        message: 'Este @username já está em uso.',
        details: { field: 'username' }
      });
    }
    if (byEmail) {
      return res.status(409).json({
        code: 'EMAIL_TAKEN',
        message: 'Este e-mail já está cadastrado.',
        details: { field: 'email' }
      });
    }
    if (byCpf) {
      return res.status(409).json({
        code: 'CPF_TAKEN',
        message: 'Este CPF já possui uma conta cadastrada.',
        details: { field: 'cpf' }
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const created = await prisma.clientAccount.create({
      data: {
        unitId,
        fullName,
        username,
        email,
        password: hashedPassword,
        cpf: formattedCpf,
        isForeigner,
        birthDate: parsedBirth.date,
        ddi,
        phone,
        fullPhone,
        lastLoginAt: new Date()
      }
    });

    await issueClientSession(req, res, created, hashedPassword);

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId, clientId: created.id });
    }

    return res.status(201).json({
      user: await formatClientForSite(created)
    });
  } catch (error) {
    if (error.code === 'P2002') {
      const target = String(error.meta?.target || '');
      if (target.includes('username')) {
        return res.status(409).json({ code: 'USERNAME_TAKEN', message: 'Este @username já está em uso.', details: {} });
      }
      if (target.includes('email')) {
        return res.status(409).json({ code: 'EMAIL_TAKEN', message: 'Este e-mail já está cadastrado.', details: {} });
      }
      if (target.includes('cpf')) {
        return res.status(409).json({ code: 'CPF_TAKEN', message: 'Este CPF já possui uma conta cadastrada.', details: {} });
      }
    }
    console.error('[Client Register Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro interno ao criar conta.',
      details: {}
    });
  }
};

export const loginClient = async (req, res) => {
  try {
    const body = req.body || {};
    const rawIdentifier = String(body.identifier || body.email || body.username || body.login || '').trim();
    const rawPassword = String(body.password || '');

    if (!rawIdentifier || !rawPassword) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe e-mail ou @username e senha.',
        details: {}
      });
    }

    if (rawIdentifier.length > 160 || rawPassword.length > 200) {
      return res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail/@username ou senha inválidos.',
        details: {}
      });
    }

    const emailCandidate = normalizeEmail(rawIdentifier);
    const usernameCandidate = normalizeUsername(rawIdentifier);

    const [client, matchedStaff] = await Promise.all([
      prisma.clientAccount.findFirst({
        where: {
          OR: [
            { email: emailCandidate },
            { username: usernameCandidate }
          ]
        }
      }),
      prisma.user.findFirst({
        where: {
          OR: [
            { username: usernameCandidate },
            ...(emailCandidate ? [{ email: emailCandidate }] : [])
          ]
        },
        include: {
          staffProfile: true
        }
      })
    ]);

    const staffUser = client?.mirrorStaffUserId
      ? (matchedStaff?.id === client.mirrorStaffUserId ? matchedStaff : null)
      : matchedStaff;

    if (staffUser) {
      const staffPassValid = await bcrypt.compare(rawPassword, staffUser.password || DUMMY_PASSWORD_HASH);
      if (staffPassValid) {
        if (!staffUser.isActive || !isStaffPortalRole(staffUser.role) ||
            (client?.mirrorStaffUserId && !isCurrentMirrorStaff(client, staffUser))) {
          return res.status(403).json({
            code: 'ACCOUNT_BLOCKED',
            message: 'Sua conta está inativa no Vórtice. Procure a gerência.',
            details: {}
          });
        }

        const mirrorClient = await ensureMirrorClientForStaffUser(staffUser);
        if (hasActiveBlock(mirrorClient)) {
          return res.status(403).json({
            code: 'ACCOUNT_BLOCKED',
            message: 'Sua conta está bloqueada pela equipe. Procure a recepção para regularizar.',
            details: {
              reason: mirrorClient.blockReason || null
            }
          });
        }

        await issueClientSession(req, res, mirrorClient, staffUser.password);
        return res.json({
          user: await formatClientForSite(mirrorClient)
        });
      }
    }

    const clientCredential = client?.mirrorStaffUserId || (client && matchedStaff?.username === client.username)
      ? null
      : await resolveClientCredential(prisma, client);
    const isPasswordValid = await bcrypt.compare(rawPassword, clientCredential || DUMMY_PASSWORD_HASH);

    if (!client || !clientCredential || !isPasswordValid) {
      return res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        message: 'E-mail/@username ou senha inválidos.',
        details: {}
      });
    }

    if (hasActiveBlock(client)) {
      return res.status(403).json({
        code: 'ACCOUNT_BLOCKED',
        message: 'Sua conta está bloqueada pela equipe. Procure a recepção para regularizar.',
        details: {
          reason: client.blockReason || null
        }
      });
    }

    await prisma.clientAccount.update({
      where: { id: client.id },
      data: { lastLoginAt: new Date() }
    });

    await issueClientSession(req, res, client, clientCredential);

    return res.json({
      user: await formatClientForSite(client)
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ code: error.code, message: error.message, details: {} });
    console.error('[Client Login Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro interno ao autenticar.',
      details: {}
    });
  }
};

export const getClientMe = async (req, res) => {
  return res.json({
    user: await formatClientForSite(req.client)
  });
};

export const updateClientProfile = async (req, res) => {
  try {
    const client = req.client;
    const body = req.body || {};

    const nextEmail = body.email !== undefined ? normalizeEmail(body.email).slice(0, 160) : client.email;
    const nextDdi = body.ddi !== undefined ? String(body.ddi || '+55').trim().slice(0, 12) : client.ddi;
    const nextPhone = body.phone !== undefined ? String(body.phone || '').trim().slice(0, 32) : client.phone;
    const nextFullPhone =
      body.fullPhone !== undefined
        ? String(body.fullPhone || '').trim().slice(0, 48)
        : `${nextDdi} ${nextPhone}`.trim().slice(0, 48);

    if (!isValidEmail(nextEmail)) {
      return res.status(400).json({
        code: 'INVALID_EMAIL',
        message: 'Informe um e-mail válido.',
        details: { field: 'email' }
      });
    }

    if (sanitizeDigits(nextPhone).length < 6) {
      return res.status(400).json({
        code: 'INVALID_PHONE',
        message: 'Informe um telefone válido.',
        details: { field: 'phone' }
      });
    }

    if (nextEmail !== client.email) {
      const taken = await prisma.clientAccount.findFirst({
        where: { email: nextEmail, id: { not: client.id } },
        select: { id: true }
      });
      if (taken) {
        return res.status(409).json({
          code: 'EMAIL_TAKEN',
          message: 'Este e-mail já está vinculado a outra conta.',
          details: { field: 'email' }
        });
      }
    }

    const updated = await prisma.clientAccount.update({
      where: { id: client.id },
      data: {
        email: nextEmail,
        ddi: nextDdi || '+55',
        phone: nextPhone,
        fullPhone: nextFullPhone
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId: client.unitId, clientId: client.id });
    }

    return res.json({
      user: await formatClientForSite(updated)
    });
  } catch (error) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        code: 'EMAIL_TAKEN',
        message: 'Este e-mail já está vinculado a outra conta.',
        details: {}
      });
    }
    console.error('[Client Profile Update Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao atualizar dados de contato.',
      details: {}
    });
  }
};

export const uploadClientAvatar = async (req, res) => {
  try {
    const client = req.client;
    if (!req.file?.buffer) {
      return res.status(400).json({
        code: 'INVALID_IMAGE',
        message: 'Selecione uma imagem para o avatar.',
        details: {}
      });
    }

    const webpBuffer = await processAvatarBufferToWebp(req.file.buffer);
    const oldKey = extractClientAvatarKey(client.avatarUrl, client.unitId);

    const updated = await prisma.clientAccount.update({
      where: { id: client.id },
      data: { avatarUrl: encodePrivateClientAvatar(webpBuffer) }
    });

    if (oldKey) {
      await deleteMediaKey(oldKey);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId: client.unitId, clientId: client.id });
    }

    const formattedUser = await formatClientForSite(updated);
    return res.json({
      avatarUrl: formattedUser.avatarUrl,
      user: formattedUser
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({
        code: error.code || 'UPLOAD_ERROR',
        message: error.message,
        details: {}
      });
    }
    console.error('[Client Avatar Upload Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao salvar avatar.',
      details: {}
    });
  }
};

export const deleteClientAvatar = async (req, res) => {
  try {
    const client = req.client;
    const oldKey = extractClientAvatarKey(client.avatarUrl, client.unitId);

    const updated = await prisma.clientAccount.update({
      where: { id: client.id },
      data: { avatarUrl: null }
    });

    if (oldKey) {
      await deleteMediaKey(oldKey);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId: client.unitId, clientId: client.id });
    }

    return res.json({
      avatarUrl: null,
      user: await formatClientForSite(updated)
    });
  } catch (error) {
    console.error('[Client Avatar Delete Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao remover avatar.',
      details: {}
    });
  }
};

export const changeClientPassword = async (req, res) => {
  try {
    const clientId = req.client.id;
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || req.body?.password || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Informe a senha atual e a nova senha.',
        details: {}
      });
    }

    if (newPassword.length < 6 || newPassword.length > 200) {
      return res.status(400).json({
        code: 'WEAK_PASSWORD',
        message: 'A nova senha deve ter pelo menos 6 caracteres.',
        details: { field: 'newPassword' }
      });
    }

    const existing = await prisma.clientAccount.findUnique({
      where: { id: clientId }
    });

    if (!existing) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Conta não encontrada.',
        details: {}
      });
    }

    if (existing.mirrorStaffUserId) {
      return res.status(403).json({
        code: 'STAFF_ACCOUNT_MANAGED',
        message: 'Altere a senha do colaborador pelo Vórtice.',
        details: {}
      });
    }

    const isValid = await bcrypt.compare(currentPassword, existing.password);
    if (!isValid) {
      return res.status(400).json({
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'A senha atual informada está incorreta.',
        details: { field: 'currentPassword' }
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const updated = await prisma.$transaction(async tx => {
      const changed = await tx.clientAccount.updateMany({
        where: { id: clientId, password: existing.password, mirrorStaffUserId: null },
        data: { password: hashedPassword, passwordChangedAt: new Date() }
      });
      if (changed.count !== 1) throw { status: 409, code: 'CREDENTIALS_CHANGED', message: 'As credenciais foram alteradas. Entre novamente.' };
      await tx.clientPortalSession.deleteMany({ where: { clientId } });
      return tx.clientAccount.findUnique({ where: { id: clientId } });
    });
    await issueClientSession(req, res, updated, hashedPassword);
    return res.json({ message: 'Senha alterada com sucesso.' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ code: error.code, message: error.message, details: {} });
    console.error('[Client Password Change Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao alterar senha.',
      details: {}
    });
  }
};

export const deleteClientAccountSelf = async (req, res) => {
  try {
    const clientId = req.client.id;
    const password = String(req.body?.password || '');

    if (!password) {
      return res.status(400).json({
        code: 'VALIDATION_ERROR',
        message: 'Confirme sua senha para excluir a conta.',
        details: { field: 'password' }
      });
    }

    const existing = await prisma.clientAccount.findUnique({
      where: { id: clientId },
      include: {
        voucherClaims: {
          select: { id: true, issuedCouponId: true, status: true }
        }
      }
    });

    if (!existing) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Conta não encontrada.',
        details: {}
      });
    }

    if (existing.mirrorStaffUserId) {
      return res.status(403).json({
        code: 'STAFF_ACCOUNT_MANAGED',
        message: 'A conta do colaborador é gerenciada no Vórtice.',
        details: {}
      });
    }

    const isValid = await bcrypt.compare(password, existing.password);
    if (!isValid) {
      return res.status(400).json({
        code: 'INVALID_PASSWORD',
        message: 'Senha incorreta. Não foi possível excluir a conta.',
        details: { field: 'password' }
      });
    }

    const avatarKeyToDelete = extractClientAvatarKey(existing.avatarUrl, existing.unitId);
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
          deletedBy: 'CLIENT',
          reason: 'Exclusão solicitada pelo próprio cliente no portal.',
          metadata: {
            voucherClaimsCount: existing.voucherClaims.length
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
    });

    if (avatarKeyToDelete) {
      await deleteMediaKey(avatarKeyToDelete);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('clients_updated', { unitId: existing.unitId, clientId: existing.id, deleted: true });
    }

    res.clearCookie(clientSessionCookieName(), clientSessionCookieOptions());
    return res.json({
      deleted: true,
      message: 'Sua conta foi excluída e seus dados liberados.'
    });
  } catch (error) {
    console.error('[Client Delete Account Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao excluir conta.',
      details: {}
    });
  }
};

export const getClientVouchers = async (req, res) => {
  try {
    const client = req.client;
    const now = new Date();
    const todayIso = getRioDateString();
    const todayStartUtc = new Date(`${todayIso}T00:00:00.000Z`);

    const [claims, clientAccount] = await Promise.all([
      prisma.clientVoucherClaim.findMany({
        where: {
          clientId: client.id,
          eventDate: { gte: todayStartUtc },
          status: { in: ['ACTIVE', 'USED'] }
        },
        orderBy: [{ eventDate: 'asc' }, { issuedAt: 'desc' }]
      }),
      prisma.clientAccount.findUnique({
        where: { id: client.id },
        select: {
          id: true,
          unitId: true,
          username: true,
          fullName: true,
          birthDate: true,
          createdAt: true,
          ...blockFields
        }
      })
    ]);

    const autoBenefits = [];

    if (clientAccount && !hasActiveBlock(clientAccount)) {
      const autoCandidates = await prisma.coupon.findMany({
        where: {
          unitId: clientAccount.unitId,
          triggerMode: 'AUTOMATIC',
          isActive: true,
          parentCouponId: null
        },
        include: {
          weekDays: true,
          couponBenefitItemRecords: {
            include: {
              product: { select: { id: true, name: true, price: true } }
            }
          },
          _count: {
            select: { couponRedemptionRecords: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      for (const voucher of autoCandidates) {
        const rules = voucher.rules || {};
        if (!rules.clientCriteriaType || rules.clientCriteriaType === 'NONE') {
          continue;
        }

        if (voucher.validityType === 'individual' && voucher.isUsed) continue;
        if (voucher.validUntil && now > new Date(voucher.validUntil)) continue;

        const usedCount = voucher._count?.couponRedemptionRecords ?? 0;
        if (voucher.usageLimit !== null && voucher.usageLimit !== undefined && usedCount >= voucher.usageLimit) {
          continue;
        }

        if (voucher.endsOn) {
          const endStr = new Date(voucher.endsOn).toISOString().split('T')[0];
          if (todayIso > endStr) continue;
        }

        if (voucher.validityType === 'pontual' && voucher.startsOn) {
          const startStr = new Date(voucher.startsOn).toISOString().split('T')[0];
          if (todayIso > startStr) continue;
        }

        const criteriaCheck = await evaluateClientCriteria(voucher, clientAccount, now);
        if (!criteriaCheck.eligible) continue;

        const todayCheck = await checkVoucherEligibility(voucher, now);
        const effect = calculateVoucherEffect(voucher, {});

        autoBenefits.push({
          id: voucher.id,
          name: voucher.name || 'Benefício Automático',
          badgeLabel: effect.badgeLabel,
          benefitType: voucher.benefitType || 'vip',
          appliesTo: voucher.appliesTo || 'ENTRY',
          description: String(rules.description || '').trim(),
          criteriaType: criteriaCheck.criteriaType,
          criteriaLabel: criteriaCheck.criteriaLabel,
          availableToday: Boolean(todayCheck.valid),
          validityType: voucher.validityType || 'indefinido',
          weekDays: (voucher.weekDays || [])
            .sort((a, b) => a.weekday - b.weekday)
            .map((w) => NUM_TO_WEEKDAY[w.weekday])
            .filter(Boolean),
          dateStart: voucher.startsOn ? new Date(voucher.startsOn).toISOString().split('T')[0] : '',
          dateEnd: voucher.endsOn ? new Date(voucher.endsOn).toISOString().split('T')[0] : '',
          timeStart: formatMinutesToTime(voucher.startsAtMinute),
          timeEnd: formatMinutesToTime(voucher.endsAtMinute)
        });
      }

      autoBenefits.sort((a, b) => {
        if (a.availableToday !== b.availableToday) return b.availableToday ? 1 : -1;
        if ((a.benefitType === 'vip') !== (b.benefitType === 'vip')) {
          return b.benefitType === 'vip' ? 1 : -1;
        }
        return 0;
      });
    }

    const formattedVouchers = claims.map((claim) => formatClaimForSite(claim, client));

    return res.json({
      vouchers: formattedVouchers,
      items: formattedVouchers,
      autoBenefits
    });
  } catch (error) {
    console.error('[Client Vouchers List Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro ao carregar seus cupons.',
      details: {}
    });
  }
};

async function generateUniqueClientVoucherCode(tx, baseCode) {
  const cleanPrefix = String(baseCode || 'IMC')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'IMC';

  for (let attempt = 0; attempt < 25; attempt++) {
    const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `${cleanPrefix}-${suffix}`;
    const [existingCoupon, existingClaim] = await Promise.all([
      tx.coupon.findUnique({ where: { code: candidate }, select: { id: true } }),
      tx.clientVoucherClaim.findUnique({ where: { code: candidate }, select: { id: true } })
    ]);
    if (!existingCoupon && !existingClaim) {
      return candidate;
    }
  }
  throw { status: 500, code: 'CODE_GENERATION_FAILED', message: 'Não foi possível gerar um código de cupom único.' };
}

export const claimClientVoucher = async (req, res) => {
  try {
    const client = req.client;
    const campaignId = String(req.body?.campaignId || '').trim();
    const eventDateStr = String(req.body?.eventDate || '').trim();

    if (!campaignId) {
      return res.status(400).json({
        code: 'CAMPAIGN_UNAVAILABLE',
        message: 'Campanha inválida ou não informada.',
        details: {}
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDateStr)) {
      return res.status(400).json({
        code: 'INVALID_EVENT_DATE',
        message: 'Selecione uma data válida no formato YYYY-MM-DD.',
        details: {}
      });
    }

    const todayIso = getRioDateString();
    const maxIso = addDaysIso(todayIso, 6);
    if (eventDateStr < todayIso || eventDateStr > maxIso) {
      return res.status(400).json({
        code: 'INVALID_EVENT_DATE',
        message: 'Cupons só podem ser emitidos para os próximos 7 dias.',
        details: { minDate: todayIso, maxDate: maxIso }
      });
    }

    const eventDateObj = new Date(`${eventDateStr}T00:00:00.000Z`);
    if (Number.isNaN(eventDateObj.getTime()) || !eventDateObj.toISOString().startsWith(eventDateStr)) {
      return res.status(400).json({
        code: 'INVALID_EVENT_DATE',
        message: 'Data do evento inválida.',
        details: {}
      });
    }

    const campaign = await prisma.coupon.findFirst({
      where: {
        id: campaignId,
        unitId: client.unitId,
        publishOnSite: true,
        isActive: true,
        parentCouponId: null
      },
      include: {
        weekDays: true,
        couponBenefitItemRecords: true
      }
    });

    if (!campaign) {
      return res.status(404).json({
        code: 'CAMPAIGN_UNAVAILABLE',
        message: 'Esta campanha não está mais disponível.',
        details: {}
      });
    }

    if (campaign.startsOn) {
      const startStr = new Date(campaign.startsOn).toISOString().split('T')[0];
      if (eventDateStr < startStr) {
        return res.status(400).json({
          code: 'CAMPAIGN_UNAVAILABLE',
          message: 'Esta campanha não está disponível para a data selecionada.',
          details: {}
        });
      }
    }
    if (campaign.endsOn) {
      const endStr = new Date(campaign.endsOn).toISOString().split('T')[0];
      if (eventDateStr > endStr) {
        return res.status(400).json({
          code: 'CAMPAIGN_UNAVAILABLE',
          message: 'Esta campanha não está disponível para a data selecionada.',
          details: {}
        });
      }
    }

    const specificDates = extractCouponSpecificDates(campaign);
    if (specificDates.length > 0) {
      if (!specificDates.includes(eventDateStr)) {
        return res.status(400).json({
          code: 'CAMPAIGN_UNAVAILABLE',
          message: 'Esta campanha é válida apenas para datas específicas.',
          details: {}
        });
      }
    } else {
      const allowedJsWeekdays = extractCouponJsWeekdays(campaign);
      const eventJsWeekday = getJsWeekdayFromIsoDate(eventDateStr);
      if (allowedJsWeekdays.length > 0 && !allowedJsWeekdays.includes(eventJsWeekday)) {
        return res.status(400).json({
          code: 'CAMPAIGN_UNAVAILABLE',
          message: 'Esta campanha não é válida para este dia da semana.',
          details: {}
        });
      }
    }

    const publicSnapshot = formatCouponForPublicSite(campaign);

    const createdClaim = await prisma.$transaction(async (tx) => {
      const duplicate = await tx.clientVoucherClaim.findUnique({
        where: {
          campaignCouponId_clientId_eventDate: {
            campaignCouponId: campaign.id,
            clientId: client.id,
            eventDate: eventDateObj
          }
        },
        select: { id: true }
      });

      if (duplicate) {
        throw {
          status: 409,
          code: 'ALREADY_CLAIMED',
          message: 'Você já emitiu um cupom desta campanha para esta data.'
        };
      }

      if (campaign.usageLimit !== null && campaign.usageLimit !== undefined) {
        const totalClaimed = await tx.clientVoucherClaim.count({
          where: {
            campaignCouponId: campaign.id,
            status: { in: ['ACTIVE', 'USED'] }
          }
        });
        if (totalClaimed >= campaign.usageLimit) {
          throw {
            status: 409,
            code: 'CAMPAIGN_SOLD_OUT',
            message: 'Os cupons desta campanha esgotaram.'
          };
        }
      }

      if (campaign.siteDailyLimit !== null && campaign.siteDailyLimit !== undefined) {
        const dailyClaimed = await tx.clientVoucherClaim.count({
          where: {
            campaignCouponId: campaign.id,
            eventDate: eventDateObj,
            status: { in: ['ACTIVE', 'USED'] }
          }
        });
        if (dailyClaimed >= campaign.siteDailyLimit) {
          throw {
            status: 409,
            code: 'DAILY_LIMIT_REACHED',
            message: 'A cota diária de cupons para esta data já foi atingida.'
          };
        }
      }

      const nominalCode = await generateUniqueClientVoucherCode(tx, campaign.code || 'SITE');
      const validUntil = new Date(`${eventDateStr}T23:59:59-03:00`);

      const issuedCoupon = await tx.coupon.create({
        data: {
          unitId: client.unitId,
          code: nominalCode,
          name: `${campaign.name || 'Cupom Site'} · @${client.username}`,
          triggerMode: 'CODE',
          appliesTo: campaign.appliesTo,
          validityType: 'individual',
          benefitType: campaign.benefitType || 'percent',
          value: campaign.value,
          usageLimit: 1,
          startsOn: eventDateObj,
          endsOn: eventDateObj,
          startsAtMinute: campaign.startsAtMinute,
          endsAtMinute: campaign.endsAtMinute,
          validUntil,
          rules: {
            ...(campaign.rules || {}),
            issuedByClientPortal: true,
            clientAccountId: client.id,
            clientUsername: client.username
          },
          parentCouponId: campaign.id,
          reservedForName: client.fullName,
          publishOnSite: false,
          isActive: true,
          isUsed: false
        }
      });

      if (campaign.couponBenefitItemRecords?.length > 0) {
        await tx.couponBenefitItem.createMany({
          data: campaign.couponBenefitItemRecords.map((bi) => ({
            couponId: issuedCoupon.id,
            productId: bi.productId,
            quantity: bi.quantity
          }))
        });
      }

      return tx.clientVoucherClaim.create({
        data: {
          unitId: client.unitId,
          campaignCouponId: campaign.id,
          issuedCouponId: issuedCoupon.id,
          clientId: client.id,
          code: nominalCode,
          eventDate: eventDateObj,
          status: 'ACTIVE',
          snapshot: {
            badge: publicSnapshot.badge,
            shortTitle: publicSnapshot.shortTitle,
            miniSubtitle: publicSnapshot.miniSubtitle,
            title: publicSnapshot.title,
            discountLabel: publicSnapshot.discountLabel,
            rules: publicSnapshot.rules
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('vouchers_updated', { unitId: client.unitId });
    }

    return res.status(201).json({
      voucher: formatClaimForSite(createdClaim, client)
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({
        code: error.code || 'CLAIM_ERROR',
        message: error.message,
        details: {}
      });
    }
    if (error.code === 'P2002') {
      return res.status(409).json({
        code: 'ALREADY_CLAIMED',
        message: 'Você já emitiu um cupom desta campanha para esta data.',
        details: {}
      });
    }
    console.error('[Client Voucher Claim Error]', error);
    return res.status(500).json({
      code: 'INTERNAL_ERROR',
      message: 'Erro interno ao emitir cupom.',
      details: {}
    });
  }
};