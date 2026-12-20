import { randomBytes } from 'node:crypto';

export const QA_UNIT = 'DEV_QA_UNIT_PROVISIONED_V1';
export const QA_SHIFT = 'DEV_QA_SHIFT_OPENED_V1';
const DELETED = 'DEV_QA_CLOSING_DELETED_V1';
const QA_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const dependentRelations = ['checkIns', 'orders', 'checkoutRecords', 'checkInEventRecords'];
const relations = Object.fromEntries([...dependentRelations, 'cashMovementRecords', 'shiftReconciliationRecords'].map((key) => [key, true]));

const findAudit = (db, unitId, entityType, entityId, action) => db.auditEvent.findFirst({
  where: { unitId, entityType, entityId, action },
  orderBy: { createdAt: 'desc' },
  select: { id: true, details: true, createdAt: true }
});

export async function isQaUnit(db, unitId) {
  return Boolean(unitId && await findAudit(db, unitId, 'Unit', unitId, QA_UNIT));
}

export async function isQaShift(db, unitId, shiftId) {
  if (!await isQaUnit(db, unitId)) return false;
  const [shift, marker] = await Promise.all([
    db.shift.findFirst({ where: { id: shiftId, unitId }, select: { openedAt: true } }),
    findAudit(db, unitId, 'Shift', shiftId, QA_SHIFT)
  ]);
  return Boolean(shift && marker?.details?.openedAt === shift.openedAt.toISOString());
}

export async function resolveQaClientCode(db) {
  for (let attempt = 0; attempt < 32; attempt++) {
    const code = 'TST' + Array.from(randomBytes(5), (byte) => QA_CODE_ALPHABET[byte & 31]).join('');
    const [checkIn, player] = await Promise.all([
      db.checkIn.findUnique({ where: { comandaCode: code }, select: { id: true } }),
      db.player.findUnique({ where: { dcode: code }, select: { id: true } })
    ]);
    if (!checkIn && !player) return { code, monthSequence: null };
  }
  throw new Error('Não foi possível gerar uma comanda de teste.');
}

const fail = (status, message) => Object.assign(new Error(message), { status });
const validCode = (code) => /^T[0-9]{5}$/.test(code);

export async function inspectQaClosing(db, unitId, id) {
  if (!validCode(id)) throw fail(400, 'Informe o código completo, no formato T12345.');
  if (!await isQaShift(db, unitId, id)) throw fail(404, 'Fechamento de homologação não encontrado nesta unidade.');
  const shift = await db.shift.findFirst({
    where: { id, unitId, status: 'CLOSED' },
    select: { id: true, openedAt: true, closedAt: true, _count: { select: relations } }
  });
  const closedAudit = await findAudit(db, unitId, 'Shift', id, 'SHIFT_CLOSED');
  if (!shift || !shift.closedAt || !closedAudit || closedAudit.createdAt < shift.openedAt) {
    throw fail(409, 'A exclusão exige um fechamento de teste concluído.');
  }

  const { _count: impact } = shift;
  const blockers = dependentRelations.filter((key) => impact[key] > 0);
  return { id, closedAt: shift.closedAt, impact, canDelete: blockers.length === 0 };
}

export async function deleteQaClosing(db, { unitId, actorId, id, confirmCode, reason }) {
  if (!validCode(id) || confirmCode !== id) throw fail(400, 'Digite exatamente o código completo do fechamento.');
  if (reason.length < 5 || reason.length > 300) throw fail(400, 'Informe um motivo entre 5 e 300 caracteres.');

  return db.$transaction(async (tx) => {
    if (!await isQaUnit(tx, unitId)) throw fail(404, 'Fechamento de homologação não encontrado nesta unidade.');
    await tx.$queryRaw`
      SELECT \`id\` FROM \`Shift\`
      WHERE \`id\` = ${id} AND \`unitId\` = ${unitId}
      FOR UPDATE
    `;
    const preview = await inspectQaClosing(tx, unitId, id);
    if (!preview.canDelete) {
      throw fail(409, 'Limpe primeiro as comandas de teste e os vínculos operacionais deste turno.');
    }

    const movements = await tx.cashMovement.deleteMany({ where: { shiftId: id } });
    const reconciliations = await tx.shiftReconciliation.deleteMany({ where: { shiftId: id } });
    const notices = await tx.notification.findMany({
      where: { unitId, category: 'CASH_MOVEMENT', createdAt: { gte: preview.closedAt } },
      select: { id: true, metadata: true }
    });
    const noticeIds = notices.filter(({ metadata }) =>
      metadata?.shiftId === id && typeof metadata?.grandTotalReported === 'number'
    ).map(({ id: notificationId }) => notificationId);
    if (noticeIds.length) {
      await tx.notification.deleteMany({ where: { id: { in: noticeIds }, unitId, category: 'CASH_MOVEMENT' } });
    }
    const removed = await tx.shift.deleteMany({ where: { id, unitId, status: 'CLOSED' } });
    if (removed.count !== 1) throw fail(409, 'O fechamento mudou. Confira novamente.');

    await tx.auditEvent.create({ data: {
      unitId, actorId, action: DELETED, entityType: 'Shift', entityId: id,
      details: { reason, closedAt: preview.closedAt.toISOString(), movements: movements.count, reconciliations: reconciliations.count }
    } });
    return { id, movements: movements.count, reconciliations: reconciliations.count };
  });
}
