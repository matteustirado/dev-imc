import prisma from '../config/db.js';

function parseInitialBalance(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 10000000) return null;
  return Number(num.toFixed(2));
}

export const openShift = async (req, res) => {
  try {
    const { initialBalance, posTerminal = 'Caixa Principal' } = req.body || {};
    const unitId = req.user.unitId;
    const userId = req.user.id;

    const parsedBalance = parseInitialBalance(initialBalance);
    if (parsedBalance === null) {
      return res.status(400).json({ error: 'O fundo de troco inicial deve ser um valor válido maior ou igual a zero.' });
    }

    const cleanTerminal = String(posTerminal || 'Caixa Principal').trim().slice(0, 80) || 'Caixa Principal';

    const existingUserShift = await prisma.shift.findFirst({
      where: { unitId, openedById: userId, status: 'OPEN' }
    });

    if (existingUserShift) {
      return res.status(409).json({
        error: `Você já possui um caixa aberto (#${existingUserShift.id}).`,
        shift: existingUserShift
      });
    }

    let uniqueShiftId = null;
    for (let attempt = 0; attempt < 100; attempt++) {
      const randomNum = Math.floor(10000 + Math.random() * 90000);
      const candidate = `T${randomNum}`;
      const exists = await prisma.shift.findUnique({
        where: { id: candidate },
        select: { id: true }
      });
      if (!exists) {
        uniqueShiftId = candidate;
        break;
      }
    }

    if (!uniqueShiftId) {
      return res.status(500).json({ error: 'Não foi possível gerar um identificador único para o turno.' });
    }

    const shift = await prisma.$transaction(async (tx) => {
      const created = await tx.shift.create({
        data: {
          id: uniqueShiftId,
          unitId,
          posTerminal: cleanTerminal,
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
            posTerminal: cleanTerminal,
            initialBalance: parsedBalance
          }
        }
      });

      return created;
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('shift_opened', { unitId, shiftId: shift.id, openedById: userId });
    }

    return res.status(201).json({ success: true, shift });
  } catch (error) {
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