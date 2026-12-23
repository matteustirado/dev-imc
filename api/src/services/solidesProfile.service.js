import { createHmac } from 'node:crypto';
import { SolidesError } from './solides.service.js';
import { getSolidesGestaoBinding } from './solidesLink.service.js';

const fail = (status, code, message) => new SolidesError(status, code, message);
const conflict = () => fail(409, 'PROFILE_CONFLICT', 'Registro mudou. Revise novamente antes de enviar.');
const denied = () => fail(403, 'PROFILE_ACCESS_DENIED', 'Permissão negada.');
const missingLink = () => fail(404, 'LINK_NOT_FOUND', 'Vínculo ativo não encontrado nesta unidade.');
const disabled = () => fail(503, 'PROFILE_WRITE_DISABLED', 'Edição Gestão aguardando validação oficial do contrato.');
const isId = value => typeof value === 'string' && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value));
const isStrongETag = etag => typeof etag === 'string' && /^"[\x21\x23-\x7e]{1,200}"$/.test(etag);
const actorAdmin = actor => actor?.unitId && actor?.role === 'ADMIN' && actor.effectiveRole !== 'SYSTEM';

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}

function digest(secret, value) {
  return createHmac('sha256', secret).update(JSON.stringify(stable(value))).digest('hex');
}

function snapshotVersion(env, link, snapshot) {
  return digest(env.JWT_SECRET, { link: link.id, providerBinding: link.providerBinding, etag: snapshot.etag, data: snapshot.data });
}

function requiredFields(data) {
  const email = typeof data?.email === 'string' ? data.email : '';
  const cpfRaw = data?.documents?.idNumber ?? data?.idNumber;
  const cpf = typeof cpfRaw === 'string' && /^[\d.\-\s]+$/.test(cpfRaw) ? cpfRaw.replace(/\D/g, '') : '';
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{11}$/.test(cpf)) return null;
  return { email, cpf };
}

function flagsReady(env) {
  return env.SOLIDES_GESTAO_PROFILE_WRITE_ENABLED === 'true' &&
    env.SOLIDES_GESTAO_PROFILE_WRITE_CONTRACT_CONFIRMED === 'true';
}

function blockedReason(env, snapshot) {
  if (!flagsReady(env)) return 'Aguardando validação oficial de escrita condicional e preservação dos campos não editados.';
  if (!isStrongETag(snapshot.etag)) return 'A Sólides não forneceu versão condicional segura.';
  if (!requiredFields(snapshot.data) || !snapshot.profile.name || snapshot.profile.name !== snapshot.data.name) return 'Campos obrigatórios do registro ainda não podem ser preservados com segurança.';
  return null;
}

function parseApproval(payload) {
  const invalid = message => fail(400, 'INVALID_PROFILE_CHANGE', message);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Object.keys(payload).some(key => !['version','changes','confirmed','reason'].includes(key)) ||
      payload.confirmed !== true || typeof payload.version !== 'string' || !/^[a-f0-9]{64}$/.test(payload.version) ||
      typeof payload.reason !== 'string' || payload.reason.trim().length < 8 || payload.reason.trim().length > 500) {
    throw invalid('Confirme a revisão individual, a versão atual e uma justificativa.');
  }
  const changes = payload.changes;
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length ||
      Object.keys(changes).some(key => !['name','positionId','departmentId'].includes(key))) {
    throw invalid('Somente nome, cargo e departamento podem ser editados.');
  }
  const clean = {};
  if (Object.hasOwn(changes, 'name')) {
    if (typeof changes.name !== 'string' || changes.name.trim().length < 2 || changes.name.trim().length > 160 ||
        /[\u0000-\u001f\u007f]/.test(changes.name)) throw invalid('Nome inválido.');
    clean.name = changes.name.trim();
  }
  for (const key of ['positionId','departmentId']) if (Object.hasOwn(changes, key)) {
    if (!isId(changes[key])) throw invalid('Identificador de cargo/departamento inválido.');
    clean[key] = changes[key];
  }
  return { version: payload.version, changes: clean, reason: payload.reason.trim() };
}

function protectedFields(data, changes) {
  const clone = { ...data };
  for (const key of ['updated_at', 'updatedAt']) delete clone[key];
  for (const [field, raw] of [['name','name'], ['positionId','position'], ['departmentId','departament']]) {
    if (Object.hasOwn(changes, field)) delete clone[raw];
  }
  return clone;
}

export function createSolidesProfileService({ prisma, reader, env = process.env }) {
  async function getLink(actor, id) {
    if (!actorAdmin(actor)) throw denied();
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,191}$/.test(id)) throw missingLink();
    const providerBinding = getSolidesGestaoBinding(actor, env);
    if (!providerBinding) throw disabled();
    const link = await prisma.solidesGestaoLink.findFirst({
      where: { id, unitId: actor.unitId, providerBinding,
        user: { unitId: actor.unitId, isActive: true, role: { not: 'DEVELOPER' } } },
      select: { id: true, userId: true, gestaoExternalId: true, providerBinding: true }
    });
    if (!link || !isId(link.gestaoExternalId)) throw missingLink();
    return link;
  }

  async function review(actor, id) {
    const link = await getLink(actor, id);
    const snapshot = await reader.getGestaoDetail(actor, link.gestaoExternalId);
    const reason = blockedReason(env, snapshot);
    return { link, snapshot, reason, version: snapshotVersion(env, link, snapshot) };
  }

  async function audit(actor, link, action, fields, reason, code) {
    await prisma.auditEvent.create({ data: {
      unitId: actor.unitId, actorId: actor.id, action, entityType: 'SolidesGestaoLink', entityId: link.id,
      details: { fields, reason, ...(code ? { code } : {}) }
    } });
  }

  return {
    async get(actor, id) {
      const { snapshot, version, reason } = await review(actor, id);
      return { ...snapshot.profile, version, writeAvailable: !reason, blockedReason: reason };
    },
    async approve(actor, id, payload) {
      if (!actorAdmin(actor)) throw denied();
      const { version, changes, reason } = parseApproval(payload);
      if (!flagsReady(env)) throw disabled();
      const reviewed = await review(actor, id);
      const { link, snapshot } = reviewed;
      if (reviewed.reason) throw disabled();
      if (version !== reviewed.version) throw conflict();
      const effectiveChanges = Object.fromEntries(Object.entries(changes).filter(([key,value]) => snapshot.profile[key] !== value));
      if (!Object.keys(effectiveChanges).length) return { status: 'applied', unchanged: true, profile: snapshot.profile };
      for (const [key, catalog] of [['positionId','cargos'], ['departmentId','departamentos']]) {
        if (!Object.hasOwn(effectiveChanges, key)) continue;
        const { items } = await reader.gestaoCatalog(actor, catalog);
        if (!items.some(item => item.externalId === effectiveChanges[key])) throw fail(422, 'CATALOG_MEMBER_NOT_FOUND', 'Cargo ou departamento não encontrado na Sólides.');
      }
      const latestLink = await getLink(actor, id);
      if (latestLink.providerBinding !== link.providerBinding || latestLink.gestaoExternalId !== link.gestaoExternalId || latestLink.userId !== link.userId) throw conflict();
      const approver = await prisma.user.findFirst({ where: { id: actor.id, unitId: actor.unitId, role: 'ADMIN', isActive: true }, select: { id: true } });
      if (!approver) throw denied();
      const request = { name: effectiveChanges.name || snapshot.data.name, ...requiredFields(snapshot.data) };
      if (effectiveChanges.positionId) request.positionId = Number(effectiveChanges.positionId);
      if (effectiveChanges.departmentId) request.departamentId = Number(effectiveChanges.departmentId);
      const changedFields = Object.keys(effectiveChanges);
      const protectedDigest = digest(env.JWT_SECRET, protectedFields(snapshot.data, effectiveChanges));
      await audit(actor, link, 'SOLIDES_GESTAO_PROFILE_WRITE_ATTEMPT', changedFields, reason);
      let acknowledged;
      try {
        ({ acknowledged } = await reader.updateGestaoProfile(actor, link.gestaoExternalId, snapshot.etag, request));
      } catch (error) {
        await audit(actor, link, 'SOLIDES_GESTAO_PROFILE_WRITE_REJECTED', changedFields, reason, error instanceof SolidesError ? error.code : 'PROVIDER_ERROR');
        throw error;
      }
      let after = null;
      try {
        after = await reader.getGestaoDetail(actor, link.gestaoExternalId);
      } catch {
        // PUT may already have been applied; absence of readback is not a retry instruction.
      }
      const verified = after && Object.entries(effectiveChanges).every(([key,value]) => after.profile[key] === value) &&
        digest(env.JWT_SECRET, protectedFields(after.data, effectiveChanges)) === protectedDigest;
      try {
        await audit(actor, link, verified ? 'SOLIDES_GESTAO_PROFILE_WRITE_VERIFIED' : 'SOLIDES_GESTAO_PROFILE_WRITE_REQUIRES_REVIEW',
          changedFields, reason, acknowledged ? 'PROVIDER_ACKNOWLEDGED' : 'PROVIDER_UNCERTAIN');
      } catch {
        return { status: 'verification_required', message: 'A auditoria falhou após o envio. Não reenvie; confira a Sólides.' };
      }
      return verified ? { status: 'applied', profile: after.profile } :
        { status: 'verification_required', message: 'Não reenvie. Confira o resultado na Sólides antes de uma nova revisão.' };
    }
  };
}
