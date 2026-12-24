import prisma from '../config/db.js';
import { syncCashLimitAlert } from '../services/cashLimitAlert.service.js';
import { readMoney } from '../services/financialIntegrity.service.js';
import { isQaUnit, QA_SHIFT } from '../services/qaShift.service.js';

function parseInitialBalance(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  try { return readMoney(raw, { max: 10000000 }); }
  catch { return null; }
}

export const openShift = async (req, res) => {
  try {
    const { initialBalance } = req.body || {};
    const unitId = req.user.unitId;
    const userId = req.user.id;

    const parsedBalance = parseInitialBalance(initialBalance);
    if (parsedBalance === null) {
      return res.status(400).json({ error: 'O fundo de troco inicial deve ser um valor válido maior ou igual a zero.' });
    }

    const shift = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT \`id\`
        FROM \`User\`
        WHERE \`id\` = ${userId}
        FOR UPDATE
      `;

      const existingUserShift = await tx.shift.findFirst({
        where: { unitId, openedById: userId, status: 'OPEN' }
      });

      if (existingUserShift) {
        throw {
          status: 409,
          message: `Você já possui um caixa aberto (#${existingUserShift.id}).`,
          shift: existingUserShift
        };
      }

      let uniqueShiftId = null;
      for (let attempt = 0; attempt < 100; attempt++) {
        const randomNum = Math.floor(10000 + Math.random() * 90000);
        const candidate = `T${randomNum}`;
        const exists = await tx.shift.findUnique({
          where: { id: candidate },
          select: { id: true }
        });
        if (!exists) {
          uniqueShiftId = candidate;
          break;
        }
      }

      if (!uniqueShiftId) {
        throw { status: 500, message: 'Não foi possível gerar um identificador único para o turno.' };
      }

      const created = await tx.shift.create({
        data: {
          id: uniqueShiftId,
          unitId,
          posTerminal: null,
          initialBalance: parsedBalance,
          openedById: userId,
          status: 'OPEN'
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: userId,
          action: 'SHIFT_OPENED',
          entityType: 'Shift',
          entityId: created.id,
          details: {
            initialBalance: parsedBalance
          }
        }
      });

      if (await isQaUnit(tx, unitId)) {
        await tx.auditEvent.create({ data: {
          unitId, actorId: userId, action: QA_SHIFT, entityType: 'Shift', entityId: created.id,
          details: { openedAt: created.openedAt.toISOString() }
        } });
      }

      return created;
    });

    const io = req.app.get('io');
    await syncCashLimitAlert({io,unitId,shiftId:shift.id});
    if (io) {
      io.emit('shift_opened', { unitId, shiftId: shift.id, openedById: userId });
    }

    return res.status(201).json({ success: true, shift });
  } catch (error) {
    if (error.status) {
      const payload = { error: error.message };
      if (error.shift) payload.shift = error.shift;
      return res.status(error.status).json(payload);
    }
    console.error('Erro ao abrir turno:', error);
    return res.status(500).json({ error: 'Erro interno ao abrir o turno.' });
  }
};

export const getCurrentShift = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const userId = req.user.id;

    const [shift, openShiftsCount] = await Promise.all([
      prisma.shift.findFirst({
        where: {
          unitId,
          openedById: userId,
          status: 'OPEN'
        },
        orderBy: { openedAt: 'desc' },
        include: {
          openedBy: {
            select: { id: true, name: true, role: true }
          },
          _count: {
            select: { checkInEventRecords: { where: { kind: 'OPENED' } } }
          }
        }
      }),
      prisma.shift.count({
        where: { unitId, status: 'OPEN' }
      })
    ]);

    return res.json({ shift, openShiftsCount });
  } catch (error) {
    console.error('Erro ao buscar turno:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar turno atual.' });
  }
};
export const openQaShift = async (req, res) => {
  if (req.user?.role !== 'DEVELOPER') return res.status(403).json({ error: 'Acesso restrito ao Console DEV.' });
  try {
    if (!await isQaUnit(prisma, req.user.unitId)) {
      return res.status(403).json({ error: 'Abra este turno em uma unidade de homologação.' });
    }
    return openShift(req, res);
  } catch (error) {
    console.error('[DEV QA Shift Open]', error);
    return res.status(500).json({ error: 'Falha ao abrir turno de teste.' });
  }
};
