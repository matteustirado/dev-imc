import crypto from 'crypto';
import prisma from '../config/db.js';
import { prepareTeamGestaoLink, attachTeamGestaoLink } from '../services/teamGestaoLink.js';
import { loadGestaoDirectoryDisplays } from '../services/solidesSync.service.js';
import { limitedStaffCredential, planStaffCredentials, provisionLimitedStaffHash } from '../services/staffPortalPolicy.js';
import {
  syncImageField,
  extractMediaKey,
  deleteMediaKey
} from '../services/storage.service.js';
import {
  ROLE_LEVELS,
  DEFAULT_SYSTEM_RELEASE,
  resolveEffectiveRole,
  resolveSystemTerminalProfile
} from '../utils/rbac.js';

const STAFF_ROLES = new Set([
  'NONE',
  'CONSUMPTION',
  'RECEPTION',
  'SUPERVISOR',
  'MARKETING',
  'ADMIN',
  'DEVELOPER'
]);

const VALID_SECTORS = ['Recepção', 'Bar', 'Limpeza', 'Segurança', 'Administrativo', 'Gerência', 'DEV'];

const SECTOR_POSITIONS = {
  'Recepção': ['Recepcionista', 'Atendente', 'Supervisor'],
  'Bar': ['Atendente', 'Barman', 'Chefe de Bar', 'Supervisor'],
  'Limpeza': ['ASG', 'Líder de Equipe', 'Supervisor'],
  'Segurança': ['Segurança 1', 'Segurança 2', 'Supervisor'],
  'Administrativo': ['Marketing', 'Compras', 'Prod. Musical'],
  'Gerência': [],
  'DEV': ['Desenvolvedor', 'Sistema']
};

const DEFAULT_SHIFT = 'Turno 1 (09:00 às 19:00)';

const VALID_SHIFTS = [
  'Turno 1 (09:00 às 19:00)',
  'Turno 2 (13:00 às 23:00)',
  'Turno 3 (19:00 às 05:00)',
  'Turno 4 (23:00 às 09:00)',
  'Integral'
];

const LEGACY_SHIFT_MAP = {
  Diurno: 'Turno 1 (09:00 às 19:00)',
  Noite: 'Turno 3 (19:00 às 05:00)',
  Madrugada: 'Turno 4 (23:00 às 09:00)',
  Integral: 'Integral'
};

function normalizeSector(rawSector) {
  const clean = String(rawSector || '').trim();
  if (clean === 'Marketing') return 'Administrativo';
  return VALID_SECTORS.includes(clean) ? clean : 'Recepção';
}

function normalizeShift(rawShift, sector = '', position = '') {
  if (sector === 'DEV' && position === 'Sistema') {
    return resolveSystemTerminalProfile('DEVELOPER', 'Sistema', rawShift)?.label || DEFAULT_SYSTEM_RELEASE;
  }
  const clean = String(rawShift || '').trim();
  if (VALID_SHIFTS.includes(clean)) return clean;
  if (LEGACY_SHIFT_MAP[clean]) return LEGACY_SHIFT_MAP[clean];
  if (sector === 'Gerência' || sector === 'Administrativo' || sector === 'DEV') return 'Integral';
  return DEFAULT_SHIFT;
}

function normalizePosition(sector, rawPosition) {
  const clean = String(rawPosition || '').trim();
  let normalized = clean === 'Chef de Bar' ? 'Chefe de Bar' : clean;

  if (sector === 'Administrativo') {
    const lower = normalized.toLowerCase();
    if (lower === 'dj' || (lower.includes('prod') && lower.includes('music'))) {
      normalized = 'Prod. Musical';
    } else if (lower.includes('compra') || lower.includes('suprimento') || lower.includes('estoque')) {
      normalized = 'Compras';
    } else if (
      lower.includes('marketing') ||
      lower.includes('social') ||
      lower.includes('design') ||
      lower.includes('coordenador')
    ) {
      normalized = 'Marketing';
    }
  }

  const allowedPositions = SECTOR_POSITIONS[sector] || [];
  if (allowedPositions.length === 0) return '';
  return allowedPositions.includes(normalized) ? normalized : allowedPositions[0];
}

function normalizeIncomingRole(rawRole) {
  if (rawRole === 'ATTENDANT' || rawRole === 'BARMAN') return 'CONSUMPTION';
  return STAFF_ROLES.has(rawRole) ? rawRole : 'RECEPTION';
}

function canActorManageRole(actor, targetRole, targetPosition = null) {
  const actorEffective = actor?.effectiveRole || resolveEffectiveRole(actor?.role, actor?.position);
  if (actorEffective === 'DEVELOPER') return true;
  if (['MARKETING', 'PROCUREMENT', 'DJ', 'SYSTEM'].includes(actorEffective)) return false;

  const targetEffective = resolveEffectiveRole(targetRole, targetPosition);
  if (targetRole === 'DEVELOPER' || targetEffective === 'DEVELOPER' || targetEffective === 'SYSTEM') {
    return false;
  }

  const actorLvl = ROLE_LEVELS[actorEffective] ?? 1;
  const targetLvl = ROLE_LEVELS[targetEffective] ?? 1;
  return actorLvl > targetLvl;
}

function isNoSystemAccessPosition(sector, position) {
  if (sector === 'Limpeza' || sector === 'Segurança') {
    return position !== 'Supervisor';
  }
  return false;
}

async function hashPassword(plainPassword) {
  let bcryptLib;
  try {
    const mod = await import('bcryptjs');
    bcryptLib = mod.default || mod;
  } catch {
    const mod = await import('bcrypt');
    bcryptLib = mod.default || mod;
  }
  return bcryptLib.hash(plainPassword, 10);
}

function parseBrDate(rawDate) {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = new Date(`${str}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const match = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dd, mm, yyyy] = match;
  const parsed = new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatBrDate(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatFixedMember(user) {
  const profile = user.staffProfile;
  const isInternalUsername = String(user.username || '').startsWith('noaccess_');
  const isLegacyAttendant = user.role === 'ATTENDANT';
  const isLegacyBarman = user.role === 'BARMAN';
  const normalizedRole = isLegacyAttendant || isLegacyBarman ? 'CONSUMPTION' : user.role;

  const fallbackSector =
    normalizedRole === 'DEVELOPER'
      ? 'DEV'
      : normalizedRole === 'ADMIN'
        ? 'Gerência'
        : normalizedRole === 'MARKETING'
          ? 'Administrativo'
          : normalizedRole === 'CONSUMPTION'
            ? 'Bar'
            : 'Recepção';

  const rawSector = profile?.sector === 'Marketing' ? 'Administrativo' : (profile?.sector || fallbackSector);
  const sector = VALID_SECTORS.includes(rawSector) ? rawSector : fallbackSector;
  const rawPosition =
    profile?.position ||
    (normalizedRole === 'DEVELOPER'
      ? 'Desenvolvedor'
      : isLegacyAttendant
        ? 'Atendente'
        : isLegacyBarman
          ? 'Barman'
          : normalizedRole === 'MARKETING'
            ? 'Marketing'
            : '');
  const position = sector === 'Administrativo'
    ? normalizePosition('Administrativo', rawPosition)
    : (rawPosition === 'Chef de Bar' ? 'Chefe de Bar' : rawPosition);

  return {
    id: user.id,
    name: user.name,
    nickname: profile?.nickname || user.name.split(' ')[0] || '',
    cpf: profile?.cpf || '',
    birthDate: formatBrDate(profile?.birthDate),
    whatsapp: profile?.whatsapp || '',
    email: user.email || '',
    emergencyName: profile?.emergencyName || '',
    emergencyPhone: profile?.emergencyPhone || '',
    username: isInternalUsername ? '' : user.username,
    role: normalizedRole,
    portalAccessEnabled: Boolean(limitedStaffCredential(user)),
    sector,
    position,
    shift: normalizeShift(profile?.schedule, sector, position),
    nfcHash: user.badgeKey || '',
    avatarBase64: profile?.avatarBase64 || null,
    isActive: user.isActive
  };
}

function formatFreelaMember(booking) {
  return {
    id: booking.id,
    name: booking.name,
    whatsapp: booking.whatsapp || '',
    sector: booking.sector === 'Marketing' ? 'Administrativo' : booking.sector,
    date: formatBrDate(booking.workDate),
    shift: booking.schedule,
    dailyRate: parseFloat(booking.dailyRate),
    avatarBase64: booking.avatarBase64 || null,
    isActive: booking.isActive
  };
}

export const getTeam = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const [users, freelas] = await Promise.all([
      prisma.user.findMany({
        where: { unitId },
        include: { staffProfile: true },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
      }),
      prisma.freelanceBooking.findMany({
        where: { unitId },
        orderBy: [{ isActive: 'desc' }, { workDate: 'desc' }]
      })
    ]);

    const gestao = await loadGestaoDirectoryDisplays({prisma,actor:req.user,userIds:users.map(user=>user.id)});
    return res.json({
      fixed: users.map(user=>({...formatFixedMember(user),gestaoReference:gestao.get(user.id)||null})),
      freelas: freelas.map(formatFreelaMember)
    });
  } catch (error) {
    console.error('Erro ao listar equipe:', error);
    return res.status(500).json({ error: 'Erro interno ao listar equipe.' });
  }
};

export const saveFixedMember = async (req, res) => {
  let avatarSync = null;

  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const data = req.body;

    const cleanName = String(data.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome completo do colaborador é obrigatório.' });
    }

    let sector = normalizeSector(data.sector);
    let position = normalizePosition(sector, data.position);
    const forcedNoAccess = isNoSystemAccessPosition(sector, position);
    let requestedRole = forcedNoAccess ? 'NONE' : normalizeIncomingRole(data.role);

    if (sector === 'DEV' || requestedRole === 'DEVELOPER') {
      sector = 'DEV';
      position = normalizePosition('DEV', data.position || 'Desenvolvedor');
      requestedRole = 'DEVELOPER';
    } else if (requestedRole === 'CONSUMPTION' && sector !== 'Bar') {
      sector = 'Bar';
      position = normalizePosition('Bar', data.position);
    } else if (requestedRole === 'MARKETING' && sector !== 'Administrativo') {
      sector = 'Administrativo';
      position = normalizePosition('Administrativo', data.position);
    }

    const schedule = normalizeShift(data.shift, sector, position);

    if (!canActorManageRole(actor, requestedRole, position)) {
      return res.status(403).json({
        error: 'Você não tem permissão para atribuir este nível de acesso.'
      });
    }

    const gestaoLink = await prepareTeamGestaoLink({ actor, data, role: requestedRole });

    if (data.id) {
      const existing = await prisma.user.findFirst({
        where: { id: data.id, unitId },
        include: { staffProfile: true }
      });

      if (!existing) {
        return res.status(404).json({ error: 'Colaborador não encontrado nesta unidade.' });
      }

      if (!canActorManageRole(actor, existing.role, existing.staffProfile?.position)) {
        return res.status(403).json({
          error: 'Você não tem permissão para editar este nível de colaborador.'
        });
      }

      const plan = planStaffCredentials({ requestedRole, data, existing, actorRole: actor.effectiveRole || resolveEffectiveRole(actor.role, actor.position) });
      const finalUsername = plan.username || (plan.replaceWithRandom
        ? `noaccess_${crypto.randomBytes(6).toString('hex')}` : existing.username);
      if (plan.username && finalUsername !== existing.username) {
        const clientConflict = await prisma.clientAccount.findUnique({
          where: { username: finalUsername },
          select: { id: true, mirrorStaffUserId: true }
        });
        if (clientConflict && clientConflict.mirrorStaffUserId !== existing.id) {
          return res.status(409).json({ error: 'Este nome de usuário já está em uso no portal de clientes.' });
        }
      }
      const cleanEmail = String(data.email || '').trim().toLowerCase() || null;
      const cleanBadgeKey = String(data.nfcHash || '').trim().toUpperCase() || null;
      let hashedPassword;
      if (plan.replaceWithRandom) {
        hashedPassword = await hashPassword(crypto.randomBytes(24).toString('hex'));
      } else if (plan.rawPassword) {
        const digest = await hashPassword(plan.rawPassword);
        hashedPassword = plan.portalEnabled ? provisionLimitedStaffHash(digest) : digest;
      }
      avatarSync = await syncImageField({
        incoming: data.avatarBase64,
        existing: existing.staffProfile?.avatarBase64 || null,
        unitId,
        folder: 'team'
      });

      const updated = await prisma.$transaction(async (tx) => {
        const userRecord = await tx.user.update({
          where: { id: existing.id },
          data: {
            name: cleanName,
            username: finalUsername,
            email: cleanEmail,
            badgeKey: cleanBadgeKey,
            role: requestedRole,
            ...(hashedPassword ? { password: hashedPassword } : {})
          }
        });

        await tx.staffProfile.upsert({
          where: { userId: existing.id },
          update: {
            nickname: String(data.nickname || '').trim() || cleanName.split(' ')[0],
            cpf: String(data.cpf || '').trim() || null,
            birthDate: parseBrDate(data.birthDate),
            whatsapp: String(data.whatsapp || '').trim() || null,
            emergencyName: String(data.emergencyName || '').trim() || null,
            emergencyPhone: String(data.emergencyPhone || '').trim() || null,
            sector,
            position: position || null,
            schedule,
            avatarBase64: avatarSync.value
          },
          create: {
            userId: existing.id,
            nickname: String(data.nickname || '').trim() || cleanName.split(' ')[0],
            cpf: String(data.cpf || '').trim() || null,
            birthDate: parseBrDate(data.birthDate),
            whatsapp: String(data.whatsapp || '').trim() || null,
            emergencyName: String(data.emergencyName || '').trim() || null,
            emergencyPhone: String(data.emergencyPhone || '').trim() || null,
            sector,
            position: position || null,
            schedule,
            avatarBase64: avatarSync.value
          }
        });

        if (requestedRole !== 'NONE' && finalUsername !== existing.username) {
          await tx.clientAccount.updateMany({
            where: { mirrorStaffUserId: existing.id },
            data: { username: finalUsername }
          });
        }
        if (hashedPassword || requestedRole !== existing.role || finalUsername !== existing.username) {
          await tx.clientPortalSession.deleteMany({ where: { client: { mirrorStaffUserId: existing.id } } });
        }

        await tx.auditEvent.create({
          data: {
            unitId,
            actorId: actor.id,
            action: 'TEAM_MEMBER_UPDATED',
            entityType: 'User',
            entityId: userRecord.id,
            details: { role: requestedRole, sector, position, schedule, portalAccessEnabled: plan.portalEnabled }
          }
        });

        await attachTeamGestaoLink(tx, { actor, member: userRecord, link: gestaoLink });

        return tx.user.findUnique({
          where: { id: existing.id },
          include: { staffProfile: true }
        });
      });

      await deleteMediaKey(avatarSync.oldKeyToDelete);

      const positionChanged = (existing.staffProfile?.position || '') !== (position || '');
      const scheduleChanged = (existing.staffProfile?.schedule || '') !== (schedule || '');
      const io = req.app.get('io');
      if (io) {
        io.emit('team_updated', { unitId });
        if (
          io.disconnectUser &&
          (existing.role !== requestedRole ||
            Boolean(hashedPassword) ||
            (requestedRole === 'CONSUMPTION' && positionChanged) ||
            (requestedRole === 'MARKETING' && positionChanged) ||
            (sector === 'DEV' && (positionChanged || (position === 'Sistema' && scheduleChanged))))
        ) {
          io.disconnectUser(existing.id, 'CREDENTIALS_OR_ROLE_CHANGED');
        }
      }

      return res.json({ success: true, member: formatFixedMember(updated) });
    }

    const plan = planStaffCredentials({ requestedRole, data, existing: null, actorRole: actor.effectiveRole || resolveEffectiveRole(actor.role, actor.position) });
    const finalUsername = plan.username || `noaccess_${crypto.randomBytes(6).toString('hex')}`;
    if (plan.username) {
      const clientConflict = await prisma.clientAccount.findUnique({
        where: { username: finalUsername },
        select: { id: true }
      });
      if (clientConflict) {
        return res.status(409).json({ error: 'Este nome de usuário já está em uso no portal de clientes.' });
      }
    }
    const digest = await hashPassword(plan.replaceWithRandom ? crypto.randomBytes(24).toString('hex') : plan.rawPassword);
    const hashedPassword = plan.portalEnabled ? provisionLimitedStaffHash(digest) : digest;
    const cleanEmail = String(data.email || '').trim().toLowerCase() || null;
    const cleanBadgeKey = String(data.nfcHash || '').trim().toUpperCase() || null;

    avatarSync = await syncImageField({
      incoming: data.avatarBase64,
      existing: null,
      unitId,
      folder: 'team'
    });

    const created = await prisma.$transaction(async (tx) => {
      const userRecord = await tx.user.create({
        data: {
          unitId,
          name: cleanName,
          username: finalUsername,
          email: cleanEmail,
          password: hashedPassword,
          badgeKey: cleanBadgeKey,
          role: requestedRole,
          isActive: true,
          staffProfile: {
            create: {
              nickname: String(data.nickname || '').trim() || cleanName.split(' ')[0],
              cpf: String(data.cpf || '').trim() || null,
              birthDate: parseBrDate(data.birthDate),
              whatsapp: String(data.whatsapp || '').trim() || null,
              emergencyName: String(data.emergencyName || '').trim() || null,
              emergencyPhone: String(data.emergencyPhone || '').trim() || null,
              sector,
              position: position || null,
              schedule,
              avatarBase64: avatarSync.value
            }
          }
        },
        include: { staffProfile: true }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'TEAM_MEMBER_CREATED',
          entityType: 'User',
          entityId: userRecord.id,
          details: { role: requestedRole, sector, position, schedule, portalAccessEnabled: plan.portalEnabled }
        }
      });

      await attachTeamGestaoLink(tx, { actor, member: userRecord, link: gestaoLink });

      return userRecord;
    });

    const io = req.app.get('io');
    if (io) io.emit('team_updated', { unitId });

    return res.status(201).json({ success: true, member: formatFixedMember(created) });
  } catch (error) {
    if (avatarSync?.uploadedKey) {
      await deleteMediaKey(avatarSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.code === 'P2002') {
      const target = String(error.meta?.target || '');
      if (target.includes('username')) {
        return res.status(409).json({ error: 'Este nome de usuário já está em uso.' });
      }
      if (target.includes('email')) {
        return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
      }
      if (target.includes('badgeKey')) {
        return res.status(409).json({ error: 'Este crachá NFC já está vinculado a outro colaborador.' });
      }
      return res.status(409).json({ error: 'Já existe um colaborador com estes dados únicos.' });
    }
    console.error('Erro ao salvar colaborador:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar colaborador.' });
  }
};

export const toggleFixedMember = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    if (id === actor.id) {
      return res.status(400).json({ error: 'Você não pode bloquear o próprio usuário.' });
    }

    const existing = await prisma.user.findFirst({
      where: { id, unitId },
      include: { staffProfile: { select: { position: true } } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Colaborador não encontrado.' });
    }

    if (!canActorManageRole(actor, existing.role, existing.staffProfile?.position)) {
      return res.status(403).json({
        error: 'Você não tem permissão para bloquear ou desbloquear este colaborador.'
      });
    }

    const updated = await prisma.$transaction(async tx => {
      const changed = await tx.user.update({ where: { id }, data: { isActive: !existing.isActive } });
      await tx.clientPortalSession.deleteMany({ where: { client: { mirrorStaffUserId: id } } });
      return changed;
    });

    await prisma.auditEvent.create({
      data: {
        unitId,
        actorId: actor.id,
        action: updated.isActive ? 'TEAM_MEMBER_ACTIVATED' : 'TEAM_MEMBER_BLOCKED',
        entityType: 'User',
        entityId: id
      }
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('team_updated', { unitId });
      if (!updated.isActive && io.disconnectUser) {
        io.disconnectUser(id, 'USER_DEACTIVATED');
      }
    }

    return res.json({ success: true, isActive: updated.isActive });
  } catch (error) {
    console.error('Erro ao alterar status do colaborador:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar status.' });
  }
};

export const deleteFixedMember = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    if (id === actor.id) {
      return res.status(400).json({ error: 'Você não pode excluir o próprio usuário.' });
    }

    const existing = await prisma.user.findFirst({
      where: { id, unitId },
      include: {
        staffProfile: { select: { avatarBase64: true, position: true } },
        _count: {
          select: {
            openedShifts: true,
            closedShifts: true,
            processedOrders: true,
            checkoutRecords: true,
            cashMovementRecords: true,
            checkInEventRecords: true,
            deliveredItems: true
          }
        }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Colaborador não encontrado.' });
    }

    if (!canActorManageRole(actor, existing.role, existing.staffProfile?.position)) {
      return res.status(403).json({
        error: 'Você não tem permissão para excluir este colaborador.'
      });
    }

    const hasHistory = Object.values(existing._count).some((count) => count > 0);

    if (hasHistory) {
      await prisma.$transaction(async tx => {
        await tx.user.update({ where: { id }, data: { isActive: false, badgeKey: null } });
        await tx.clientPortalSession.deleteMany({ where: { client: { mirrorStaffUserId: id } } });
      });

      const io = req.app.get('io');
      if (io) {
        io.emit('team_updated', { unitId });
        if (io.disconnectUser) {
          io.disconnectUser(id, 'USER_REMOVED');
        }
      }

      return res.json({
        success: true,
        archived: true,
        message: 'Colaborador possui histórico operacional e foi desativado para preservar a auditoria.'
      });
    }

    const avatarKeyToDelete = extractMediaKey(existing.staffProfile?.avatarBase64, unitId);

    await prisma.$transaction(async (tx) => {
      await tx.clientPortalSession.deleteMany({ where: { client: { mirrorStaffUserId: id } } });
      await tx.staffProfile.deleteMany({ where: { userId: id } });
      await tx.user.delete({ where: { id } });
    });

    await deleteMediaKey(avatarKeyToDelete);

    const io = req.app.get('io');
    if (io) {
      io.emit('team_updated', { unitId });
      if (io.disconnectUser) {
        io.disconnectUser(id, 'USER_REMOVED');
      }
    }

    return res.json({ success: true, archived: false });
  } catch (error) {
    console.error('Erro ao excluir colaborador:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir colaborador.' });
  }
};

export const saveFreelaMember = async (req, res) => {
  let avatarSync = null;

  try {
    const unitId = req.user.unitId;
    const data = req.body;

    const cleanName = String(data.name || '').trim();
    const parsedRate = parseFloat(String(data.dailyRate || '').replace(',', '.'));
    const workDate = parseBrDate(data.date) || new Date();
    const schedule = String(data.shift || '').trim();
    const normalizedSector = normalizeSector(data.sector);
    const sector = normalizedSector !== 'DEV' ? normalizedSector : 'Recepção';

    if (!cleanName || Number.isNaN(parsedRate) || parsedRate <= 0) {
      return res.status(400).json({ error: 'Nome e valor da diária válido são obrigatórios.' });
    }

    if (!schedule) {
      return res.status(400).json({ error: 'Informe o horário combinado para o freelancer.' });
    }

    let existing = null;
    if (data.id) {
      existing = await prisma.freelanceBooking.findFirst({ where: { id: data.id, unitId } });
      if (!existing) {
        return res.status(404).json({ error: 'Agendamento de freelancer não encontrado.' });
      }
    }

    avatarSync = await syncImageField({
      incoming: data.avatarBase64,
      existing: existing?.avatarBase64 || null,
      unitId,
      folder: 'team'
    });

    const payload = {
      unitId,
      name: cleanName,
      whatsapp: String(data.whatsapp || '').trim() || null,
      sector,
      workDate,
      schedule,
      dailyRate: Number(parsedRate.toFixed(2)),
      avatarBase64: avatarSync.value
    };

    const record = existing
      ? await prisma.freelanceBooking.update({
          where: { id: existing.id },
          data: payload
        })
      : await prisma.freelanceBooking.create({
          data: { ...payload, isActive: true }
        });

    await deleteMediaKey(avatarSync.oldKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('team_updated', { unitId });

    return res.status(200).json({ success: true, member: formatFreelaMember(record) });
  } catch (error) {
    if (avatarSync?.uploadedKey) {
      await deleteMediaKey(avatarSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar freelancer:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar freelancer.' });
  }
};

export const toggleFreelaMember = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.freelanceBooking.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Agendamento não encontrado.' });
    }

    const updated = await prisma.freelanceBooking.update({
      where: { id },
      data: { isActive: !existing.isActive }
    });

    const io = req.app.get('io');
    if (io) io.emit('team_updated', { unitId });

    return res.json({ success: true, isActive: updated.isActive });
  } catch (error) {
    console.error('Erro ao alterar status do freelancer:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar status.' });
  }
};

export const deleteFreelaMember = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.freelanceBooking.findFirst({ where: { id, unitId } });
    if (!existing) {
      return res.status(404).json({ error: 'Agendamento não encontrado.' });
    }

    const avatarKeyToDelete = extractMediaKey(existing.avatarBase64, unitId);

    await prisma.freelanceBooking.delete({ where: { id } });
    await deleteMediaKey(avatarKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('team_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao excluir freelancer:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir freelancer.' });
  }
};
