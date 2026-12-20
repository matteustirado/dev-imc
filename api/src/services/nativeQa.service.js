import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { QA_UNIT } from './qaShift.service.js';

const ORIGIN = 'DEV_NATIVE_QA_V1';

export function nativeQaIds(actor) {
  if (actor?.role !== 'DEVELOPER' || !actor.id || !actor.unitId) return null;
  const key = createHash('sha256').update(JSON.stringify([actor.unitId, actor.id])).digest('hex').slice(0, 24);
  return { unitId: 'qa-dev-' + key, userId: 'qa-actor-' + key };
}

const invalid = () => Object.assign(new Error('Ambiente de teste indisponível para esta sessão.'), { status: 409 });

export async function findNativeQa(db, actor) {
  const ids = nativeQaIds(actor);
  if (!ids) throw Object.assign(new Error('Acesso restrito ao Console DEV.'), { status: 403 });
  const [unit, sandboxUser, record] = await Promise.all([
    db.unit.findUnique({ where: { id: ids.unitId }, select: { id: true, isActive: true } }),
    db.user.findUnique({ where: { id: ids.userId }, select: { id: true, name: true, unitId: true, role: true, isActive: true } }),
    db.auditEvent.findFirst({ where: {
      unitId: ids.unitId, entityType: 'Unit', entityId: ids.unitId, action: QA_UNIT, actorId: actor.id
    }, select: { details: true } })
  ]);
  if (!unit && !sandboxUser && !record) return null;
  if (unit?.isActive !== false || !sandboxUser || sandboxUser.isActive || sandboxUser.role !== 'DEVELOPER' ||
      sandboxUser.unitId !== unit.id || record?.details?.version !== ORIGIN || record.details.sourceUnitId !== actor.unitId) {
    throw invalid();
  }
  return { unitId: unit.id, user: { ...sandboxUser, effectiveRole: 'DEVELOPER' } };
}

export async function ensureNativeQa(db, actor) {
  const previous = await findNativeQa(db, actor);
  if (previous) return previous;

  const ids = nativeQaIds(actor);
  const password = await bcrypt.hash(randomBytes(48).toString('base64'), 12);

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT \`id\` FROM \`User\`
      WHERE \`id\` = ${actor.id} AND \`unitId\` = ${actor.unitId} AND \`isActive\` = true AND \`role\` = 'DEVELOPER'
      FOR UPDATE
    `.then((rows) => { if (rows.length !== 1) throw invalid(); });
    const current = await findNativeQa(tx, actor);
    if (current) return current;

    const { unitId, userId } = ids;
    await tx.unit.create({ data: { id: unitId, name: 'Vórtice · Teste DEV', isActive: false, timezone: 'America/Sao_Paulo' } });
    await tx.user.create({ data: {
      id: userId, unitId, username: userId, name: 'Operador técnico de teste',
      role: 'DEVELOPER', isActive: false, password
    } });
    await tx.unitSettings.create({ data: {
      unitId, companyName: 'HOMOLOGAÇÃO', basePrice: 20, nfcEnabled: false,
      returnsEnabled: true, returnTimeLimit: 60, autoPrintEnabled: false, cashDrawerPulse: false
    } });
    const tier = await tx.lockerTier.create({ data: {
      unitId, name: 'Teste DEV', price: 0, width: 30, height: 30, depth: 30
    } });
    await tx.locker.createMany({ data: ['QA01', 'QA02', 'QA03'].map((number) => ({ unitId, tierId: tier.id, number })) });
    const category = await tx.category.create({ data: { unitId, name: 'Adicionais de teste', group: 'Adicionais' } });
    await tx.product.create({ data: { unitId, categoryId: category.id, name: 'Adicional fictício', kind: 'ADDITIONAL', price: 10 } });
    await tx.auditEvent.create({ data: {
      unitId, actorId: actor.id, action: QA_UNIT, entityType: 'Unit', entityId: unitId,
      details: { version: ORIGIN, sourceUnitId: actor.unitId }
    } });
    return findNativeQa(tx, actor);
  });
}

export function bindNativeHandler(context, body = {}, params = {}) {
  if (!context?.unitId || !context.user?.id || context.user.unitId !== context.unitId || context.user.isActive !== false) {
    throw invalid();
  }
  return { user: context.user, body, params, app: { get: () => undefined } };
}
