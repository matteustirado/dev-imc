import { createHmac } from 'node:crypto';
import { SolidesError, getSolidesStatus, parseSolidesPagination } from './solides.service.js';

const select = {
  id: true, userId: true, gestaoExternalId: true, approvedAt: true, approvedById: true, verifiedAt: true
};

const notEnabled = () => new SolidesError(503, 'SOLIDES_LINKS_DISABLED', 'Vínculos Sólides ainda não habilitados para esta unidade.');
const invalid = message => new SolidesError(400, 'INVALID_LINK', message);
const denied = () => new SolidesError(403, 'LINK_ACCESS_DENIED', 'Permissão negada para vínculos Sólides.');
const missing = () => new SolidesError(404, 'LINK_NOT_FOUND', 'Vínculo ou colaborador não encontrado nesta unidade.');
const conflict = () => new SolidesError(409, 'LINK_ALREADY_EXISTS', 'Já existe vínculo para este colaborador ou identificador externo. Revogue-o explicitamente antes de vincular novamente.');

function localLinksEnabled(actor, env) {
  return env.SOLIDES_GESTAO_LINKS_ENABLED === 'true' && Boolean(actor?.unitId && actor.unitId === env.SOLIDES_UNIT_ID?.trim());
}

function canList(actor) {
  return Boolean(actor?.unitId && ['ADMIN','DEVELOPER'].includes(actor.role) && actor.effectiveRole !== 'SYSTEM');
}

function canApprove(actor) {
  return canList(actor) && actor.role === 'ADMIN';
}

export function getGestaoProviderBinding(actor, env) {
  if (!getSolidesStatus(actor, env).gestao.configured || typeof env.JWT_SECRET !== 'string' || env.JWT_SECRET.length < 32) return null;
  return createHmac('sha256', env.JWT_SECRET).update(JSON.stringify([
    actor.unitId, env.SOLIDES_GESTAO_UNIT_NAME.trim().normalize('NFC').toLocaleLowerCase('pt-BR'),
    env.SOLIDES_GESTAO_TOKEN.trim()
  ])).digest('hex');
}

export function getSolidesGestaoBinding(actor, env) {
  return localLinksEnabled(actor, env) ? getGestaoProviderBinding(actor, env) : null;
}

function identifier(value, label) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,191}$/.test(value)) {
    throw invalid(label + ' inválido.');
  }
  return value;
}

function approval(payload, allowedKeys) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !allowedKeys.includes(key)) || payload.confirmed !== true ||
      typeof payload.reason !== 'string' || payload.reason.trim().length < 8 || payload.reason.trim().length > 500) {
    throw invalid('Confirme explicitamente a ação e informe uma justificativa (8 a 500 caracteres).');
  }
  return payload.reason.trim();
}

function validExternalId(value) {
  return typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
}

function activeTarget(where) {
  return { ...where, isActive: true, role: { not: 'DEVELOPER' } };
}

function isTerminal(user) {
  return user?.role === 'DEVELOPER' && String(user.staffProfile?.position || '').trim().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'sistema';
}

export function createSolidesLinkService({ prisma, reader, env = process.env, now = () => new Date() }) {
  return {
    async list(actor, query = {}) {
      if (!canList(actor)) throw denied();
      const { page, pageSize } = parseSolidesPagination(query);
      if (!localLinksEnabled(actor, env)) return { items: [], enabled: false, canRevoke: false, page, pageSize, hasMore: false };
      const currentBinding = getSolidesGestaoBinding(actor, env);
      const records = await prisma.solidesGestaoLink.findMany({
        where: { unitId: actor.unitId },
        orderBy: [{ approvedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize + 1,
        select: { ...select, providerBinding: true, user: { select: { unitId: true, isActive: true, role: true } } }
      });
      return {
        items: records.slice(0, pageSize).map(({ providerBinding, user, ...record }) => ({
          ...record, status: currentBinding && providerBinding === currentBinding && user?.unitId === actor.unitId && user?.isActive && user?.role !== 'DEVELOPER' ? 'linked' : 'revalidation_required'
        })),
        enabled: Boolean(currentBinding && canApprove(actor)),
        canRevoke: canApprove(actor),
        page, pageSize, hasMore: records.length > pageSize
      };
    },

    async myLinked(actor) {
      if (!actor?.id || actor.role === 'DEVELOPER' || actor.effectiveRole === 'SYSTEM') return false;
      const providerBinding = getSolidesGestaoBinding(actor, env);
      if (!providerBinding) return false;
      const linked = await prisma.solidesGestaoLink.findFirst({
        where: { userId: actor.id, unitId: actor.unitId, providerBinding, user: { unitId: actor.unitId, isActive: true, role: { not: 'DEVELOPER' } } },
        select: { id: true }
      });
      return Boolean(linked);
    },

    async approve(actor, payload) {
      if (!canApprove(actor)) throw denied();
      const reason = approval(payload, ['userId', 'gestaoExternalId', 'confirmed', 'reason']);
      const userId = identifier(payload.userId, 'Colaborador');
      const gestaoExternalId = payload.gestaoExternalId;
      if (!validExternalId(gestaoExternalId)) throw invalid('Identificador externo inválido.');
      const providerBinding = getSolidesGestaoBinding(actor, env);
      if (!providerBinding) throw notEnabled();
      const where = activeTarget({ id: userId, unitId: actor.unitId });
      const memberSelect = { id: true, role: true, staffProfile: { select: { position: true } } };
      const member = await prisma.user.findFirst({ where, select: memberSelect });
      if (!member || member.role === 'DEVELOPER' || isTerminal(member)) throw missing();
      const already = await prisma.solidesGestaoLink.findFirst({
        where: { unitId: actor.unitId, OR: [{ userId }, { gestaoExternalId }] },
        select: { id: true }
      });
      if (already) throw conflict();
      const verified = await reader.verifyGestaoCollaborator(actor, gestaoExternalId);
      if (verified?.verified !== true) throw missing();
      const verifiedAt = now();
      if (getSolidesGestaoBinding(actor, env) !== providerBinding) throw notEnabled();
      try {
        return await prisma.$transaction(async tx => {
          const [stillActive, approver] = await Promise.all([
            tx.user.findFirst({ where, select: memberSelect }),
            tx.user.findFirst({ where: { id: actor.id, unitId: actor.unitId, role: 'ADMIN', isActive: true }, select: { id: true } })
          ]);
          if (!stillActive || stillActive.role === 'DEVELOPER' || isTerminal(stillActive)) throw missing();
          if (!approver) throw denied();
          const link = await tx.solidesGestaoLink.create({
            data: { unitId: actor.unitId, userId, gestaoExternalId, providerBinding, approvedById: actor.id, approvedAt: verifiedAt, verifiedAt },
            select
          });
          await tx.auditEvent.create({
            data: { unitId: actor.unitId, actorId: actor.id, action: 'SOLIDES_GESTAO_LINK_APPROVED', entityType: 'SolidesGestaoLink',
              entityId: link.id, details: { userId, gestaoExternalId, reason } }
          });
          return link;
        });
      } catch (error) {
        if (error?.code === 'P2002') throw conflict();
        throw error;
      }
    },

    async revoke(actor, linkId, payload) {
      if (!canApprove(actor)) throw denied();
      const reason = approval(payload, ['confirmed', 'reason']);
      const id = identifier(linkId, 'Vínculo');
      if (!localLinksEnabled(actor, env)) throw notEnabled();
      return prisma.$transaction(async tx => {
        const approver = await tx.user.findFirst({
          where: { id: actor.id, unitId: actor.unitId, role: 'ADMIN', isActive: true }, select: { id: true }
        });
        if (!approver) throw denied();
        const link = await tx.solidesGestaoLink.findFirst({
          where: { id, unitId: actor.unitId }, select: { id: true, userId: true, gestaoExternalId: true }
        });
        if (!link) throw missing();
        const deleted = await tx.solidesGestaoLink.deleteMany({ where: { id, unitId: actor.unitId } });
        if (deleted.count !== 1) throw missing();
        await tx.auditEvent.create({
          data: { unitId: actor.unitId, actorId: actor.id, action: 'SOLIDES_GESTAO_LINK_REVOKED', entityType: 'SolidesGestaoLink',
            entityId: id, details: { userId: link.userId, gestaoExternalId: link.gestaoExternalId, reason } }
        });
        return { revoked: true };
      });
    }
  };
}
