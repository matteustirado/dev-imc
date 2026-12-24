import prisma from '../config/db.js';
import { syncCashLimitAlert } from '../services/cashLimitAlert.service.js';
import { readMoney } from '../services/financialIntegrity.service.js';
import { issueClosePrintGrant } from '../services/closePrintGrant.service.js';
import { isQaShift } from '../services/qaShift.service.js';
import {
  dispatchNotification,
  dispatchApprovalRequest
} from '../services/notification.service.js';

const MANAGER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

function isTestOnlyCheckout(checkout) {
  const accounts = checkout?.checkoutAccountRecords || [];
  return accounts.length > 0 && accounts.every((acc) => Boolean(acc.checkIn?.isTest));
}

function formatCompanyInfo(settings, unitName) {
  return {
    name: settings?.companyName || unitName || 'Vórtice Club',
    cnpj: settings?.cnpj || '',
    address: settings?.address || '',
    phone: settings?.contactPhone || ''
  };
}

function formatMovement(mov) {
  return {
    id: mov.id,
    kind: mov.kind,
    amount: parseFloat(mov.amount),
    reason: mov.reason || '',
    fiscalNumber: mov.fiscalNumber || '',
    supplier: mov.supplier || '',
    occurredAt: mov.occurredAt,
    actorName: mov.actor?.name || ''
  };
}

function formatPendingApproval(notif) {
  const meta = notif.metadata && typeof notif.metadata === 'object' ? notif.metadata : {};
  const payload = meta.payload || {};
  return {
    id: notif.id,
    kind: payload.kind || 'WITHDRAWAL',
    amount: parseFloat(payload.amount || 0),
    reason: payload.reason || '',
    fiscalNumber: payload.fiscalNumber || '',
    status: meta.approvalStatus || 'PENDING',
    createdAt: notif.createdAt.toISOString(),
    decidedAt: notif.confirmedAt ? notif.confirmedAt.toISOString() : null,
    decidedByName: notif.confirmedBy?.name || meta.decidedByName || null,
    decisionNote: meta.decisionNote || null
  };
}

function formatCurrencyBrl(value) {
  return (Number(value) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  });
}

function parseNonNegativeMoney(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  try { return readMoney(raw, { max: 10000000 }); }
  catch { return null; }
}

export const getCurrentCloseData = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;

    const [activeShift, settings, unit] = await Promise.all([
      prisma.shift.findFirst({
        where: { unitId, openedById: actorId, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        include: {
          openedBy: { select: { id: true, name: true } },
          cashMovementRecords: {
            include: {
              actor: { select: { id: true, name: true } }
            },
            orderBy: { occurredAt: 'desc' }
          }
        }
      }),
      prisma.unitSettings.findUnique({ where: { unitId } }),
      prisma.unit.findUnique({ where: { id: unitId }, select: { name: true } })
    ]);

    if (!activeShift) {
      return res.status(404).json({ error: 'Você não possui um caixa aberto nesta unidade.' });
    }

    const qaShift = await isQaShift(prisma, unitId, activeShift.id);
    const [openCheckInsCount, otherOpenShiftsCount, recentApprovalRows] = await Promise.all([
      prisma.checkIn.count({
        where: {
          status: 'OPEN',
          isTest: qaShift,
          shift: { unitId }
        }
      }),
      prisma.shift.count({
        where: {
          unitId,
          status: 'OPEN',
          id: { not: activeShift.id }
        }
      }),
      prisma.notification.findMany({
        where: {
          unitId,
          createdById: actorId,
          category: 'CASH_MOVEMENT',
          requiresConfirmation: true,
          createdAt: { gte: activeShift.openedAt }
        },
        include: {
          confirmedBy: { select: { name: true } }
        },
        orderBy: { createdAt: 'desc' },
        take: 40
      })
    ]);

    const pendingApprovals = recentApprovalRows
      .filter((n) => {
        const meta = n.metadata || {};
        return (
          meta.isApprovalRequest &&
          meta.approvalType === 'CASH_MOVEMENT_APPROVAL' &&
          meta.payload?.shiftId === activeShift.id &&
          meta.approvalStatus !== 'APPROVED'
        );
      })
      .map(formatPendingApproval);

    return res.json({
      shift: {
        id: activeShift.id,
        shortCode: activeShift.id.slice(0, 8).toUpperCase(),
        initialBalance: parseFloat(activeShift.initialBalance || 0),
        openedAt: activeShift.openedAt,
        openedByName: activeShift.openedBy?.name || ''
      },
      movements: activeShift.cashMovementRecords.map(formatMovement),
      pendingApprovals,
      openCheckInsCount,
      otherOpenShiftsCount,
      company: formatCompanyInfo(settings, unit?.name)
    });
  } catch (error) {
    console.error('Erro ao buscar dados de fechamento:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar fechamento de caixa.' });
  }
};

export const createCashMovement = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const effectiveRole = actor.effectiveRole || actor.role;
    const isManager = MANAGER_ROLES.includes(effectiveRole);
    const { kind, amount, reason, fiscalNumber, supplier } = req.body || {};

    const allowedKinds = ['WITHDRAWAL', 'FISCAL_EXPENSE', 'FLOAT', 'ADJUSTMENT'];
    if (!allowedKinds.includes(kind)) {
      return res.status(400).json({ error: 'Tipo de movimentação inválido.' });
    }

    if ((kind === 'FLOAT' || kind === 'ADJUSTMENT') && !isManager) {
      return res.status(403).json({ error: 'Apenas Supervisor ou Gerente pode lançar suprimentos ou ajustes.' });
    }

    const parsedAmount = parseNonNegativeMoney(amount);
    if (parsedAmount === null || parsedAmount <= 0 || parsedAmount > 1000000) {
      return res.status(400).json({ error: 'Informe um valor válido maior que zero.' });
    }

    const cleanReasonText = String(reason || '').trim().slice(0, 300);
    if (kind === 'FISCAL_EXPENSE' && !cleanReasonText) {
      return res.status(400).json({ error: 'Informe o motivo da NF avulsa.' });
    }

    const roundedAmount = Number(parsedAmount.toFixed(2));
    const cleanReason = cleanReasonText || (kind === 'WITHDRAWAL' ? 'Sangria de caixa' : null);
    const cleanFiscalNumber = fiscalNumber ? String(fiscalNumber).trim().slice(0, 120) : null;
    const cleanSupplier = supplier ? String(supplier).trim().slice(0, 120) : null;
    const io = req.app.get('io');

    if (!isManager && (kind === 'WITHDRAWAL' || kind === 'FISCAL_EXPENSE')) {
      const openShift = await prisma.shift.findFirst({
        where: {
          unitId,
          openedById: actor.id,
          status: 'OPEN'
        },
        orderBy: { openedAt: 'desc' },
        select: { id: true }
      });

      if (!openShift) {
        return res.status(404).json({ error: 'Você precisa ter um caixa aberto para solicitar movimentações.' });
      }

      const approval = await dispatchApprovalRequest({
        io,
        unitId,
        category: 'CASH_MOVEMENT',
        approvalType: 'CASH_MOVEMENT_APPROVAL',
        title:
          kind === 'WITHDRAWAL'
            ? `Aprovar Sangria · ${formatCurrencyBrl(roundedAmount)}`
            : `Aprovar NF Avulsa · ${formatCurrencyBrl(roundedAmount)}`,
        body:
          kind === 'WITHDRAWAL'
            ? `${actor.name} solicitou uma sangria de caixa no valor de ${formatCurrencyBrl(roundedAmount)}. Deseja aprovar ou recusar?`
            : `${actor.name} solicitou lançamento de NF Avulsa no valor de ${formatCurrencyBrl(roundedAmount)} (${cleanReason}). Deseja aprovar ou recusar?`,
        payload: {
          shiftId: openShift.id,
          kind,
          amount: roundedAmount,
          reason: cleanReason,
          fiscalNumber: cleanFiscalNumber,
          supplier: cleanSupplier
        },
        actor
      });

      return res.status(202).json({
        success: true,
        pendingApproval: true,
        approval
      });
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedShifts = await tx.$queryRaw`
        SELECT \`id\`, \`status\`
        FROM \`Shift\`
        WHERE \`unitId\` = ${unitId}
          AND \`openedById\` = ${actor.id}
          AND \`status\` = 'OPEN'
        ORDER BY \`openedAt\` DESC
        LIMIT 1
        FOR UPDATE
      `;

      const lockedShift = lockedShifts[0];
      if (!lockedShift || lockedShift.status !== 'OPEN') {
        throw { status: 404, message: 'Você precisa ter um caixa aberto para registrar movimentações.' };
      }

      const [settings, unit] = await Promise.all([
        tx.unitSettings.findUnique({ where: { unitId } }),
        tx.unit.findUnique({ where: { id: unitId }, select: { name: true } })
      ]);

      const created = await tx.cashMovement.create({
        data: {
          shiftId: lockedShift.id,
          actorId: actor.id,
          kind,
          amount: roundedAmount,
          reason: cleanReason,
          fiscalNumber: cleanFiscalNumber,
          supplier: cleanSupplier
        },
        include: {
          actor: { select: { id: true, name: true } }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'CASH_MOVEMENT_CREATED',
          entityType: 'CashMovement',
          entityId: created.id,
          details: {
            shiftId: lockedShift.id,
            kind,
            amount: roundedAmount,
            reason: cleanReason
          }
        }
      });

      return {
        movement: created,
        shiftId: lockedShift.id,
        company: formatCompanyInfo(settings, unit?.name)
      };
    });

    await syncCashLimitAlert({io,unitId,shiftId:outcome.shiftId});
    if (io) io.emit('cash_movements_updated', { unitId, shiftId: outcome.shiftId });

    const shortCode = outcome.movement.id.slice(0, 6).toUpperCase();
    if (kind === 'WITHDRAWAL' || kind === 'FISCAL_EXPENSE') {
      await dispatchNotification({
        io,
        unitId,
        category: 'CASH_MOVEMENT',
        severity: 'INFO',
        title:
          kind === 'WITHDRAWAL'
            ? `Sangria #${shortCode} · ${formatCurrencyBrl(roundedAmount)}`
            : `NF Avulsa #${shortCode} · ${formatCurrencyBrl(roundedAmount)}`,
        body:
          kind === 'WITHDRAWAL'
            ? `Sangria #${shortCode} no valor de ${formatCurrencyBrl(roundedAmount)} registrada por ${actor.name}.`
            : `NF Avulsa #${shortCode} no valor de ${formatCurrencyBrl(roundedAmount)} (${cleanReason}) registrada por ${actor.name}.`,
        metadata: {
          movementId: outcome.movement.id,
          shiftId: outcome.shiftId,
          kind,
          amount: roundedAmount,
          reason: cleanReason
        },
        requiresConfirmation: false,
        createdById: actor.id,
        targetRoles: ['SUPERVISOR', 'ADMIN'],
        excludeUserId: actor.id
      });
    }

    return res.status(201).json({
      success: true,
      movement: formatMovement(outcome.movement),
      shiftShortCode: outcome.shiftId.slice(0, 8).toUpperCase(),
      company: outcome.company
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao registrar movimentação de caixa:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar movimentação.' });
  }
};

export const deleteCashMovement = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actor = req.user;
    const effectiveRole = actor.effectiveRole || actor.role;
    const isManager = MANAGER_ROLES.includes(effectiveRole);
    const { id } = req.params;

    const deletedShiftId = await prisma.$transaction(async (tx) => {
      const movement = await tx.cashMovement.findFirst({
        where: {
          id,
          shift: { unitId }
        },
        include: {
          shift: { select: { id: true, openedById: true, status: true } }
        }
      });

      if (!movement) {
        throw { status: 404, message: 'Movimentação não encontrada ou turno já encerrado.' };
      }

      const lockedShifts = await tx.$queryRaw`
        SELECT \`id\`, \`status\`, \`openedById\`
        FROM \`Shift\`
        WHERE \`id\` = ${movement.shiftId}
          AND \`unitId\` = ${unitId}
        LIMIT 1
        FOR UPDATE
      `;

      const lockedShift = lockedShifts[0];
      if (!lockedShift || lockedShift.status !== 'OPEN') {
        throw { status: 409, message: 'Não é possível remover movimentações de um turno já encerrado.' };
      }

      if (!isManager) {
        throw {
          status: 403,
          message: 'Apenas Supervisor ou Gerente pode remover uma movimentação já aprovada.'
        };
      }

      const deleteResult = await tx.cashMovement.deleteMany({
        where: { id: movement.id, shiftId: lockedShift.id }
      });

      if (deleteResult.count !== 1) {
        throw { status: 404, message: 'Movimentação já foi removida.' };
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'CASH_MOVEMENT_DELETED',
          entityType: 'CashMovement',
          entityId: movement.id,
          details: {
            shiftId: movement.shiftId,
            kind: movement.kind,
            amount: parseFloat(movement.amount),
            reason: movement.reason || null
          }
        }
      });

      return movement.shiftId;
    });

    const io = req.app.get('io');
    await syncCashLimitAlert({io,unitId,shiftId:deletedShiftId});
    if (io) io.emit('cash_movements_updated', { unitId, shiftId: deletedShiftId });

    return res.json({ success: true });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao remover movimentação de caixa:', error);
    return res.status(500).json({ error: 'Erro interno ao remover movimentação.' });
  }
};

export const finalizeShiftClose = async (req, res) => {
  const unitId = req.user.unitId;
  const actorId = req.user.id;
  const { counts = {}, observations = '' } = req.body || {};

  const countedPix = parseNonNegativeMoney(counts.pix);
  const countedCredit = parseNonNegativeMoney(counts.credit);
  const countedDebit = parseNonNegativeMoney(counts.debit);
  const countedCashDrawer = parseNonNegativeMoney(counts.cash);

  if (
    countedPix === null ||
    countedCredit === null ||
    countedDebit === null ||
    countedCashDrawer === null
  ) {
    return res.status(400).json({ error: 'Os valores declarados no fechamento não podem ser negativos e devem ser números válidos.' });
  }

  try {
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedShifts = await tx.$queryRaw`
        SELECT \`id\`, \`status\`
        FROM \`Shift\`
        WHERE \`unitId\` = ${unitId}
          AND \`openedById\` = ${actorId}
          AND \`status\` = 'OPEN'
        ORDER BY \`openedAt\` DESC
        LIMIT 1
        FOR UPDATE
      `;

      const lockedShift = lockedShifts[0];
      if (!lockedShift || lockedShift.status !== 'OPEN') {
        throw { status: 404, message: 'Você não possui um caixa aberto para encerramento.' };
      }

      const [activeShift, settings, unit] = await Promise.all([
        tx.shift.findUnique({
          where: { id: lockedShift.id },
          include: {
            openedBy: { select: { name: true } },
            cashMovementRecords: true,
            checkoutRecords: {
              include: {
                checkoutPaymentRecords: true,
                checkoutAccountRecords: {
                  include: {
                    checkIn: { select: { isTest: true } }
                  }
                }
              }
            }
          }
        }),
        tx.unitSettings.findUnique({ where: { unitId } }),
        tx.unit.findUnique({ where: { id: unitId }, select: { name: true } })
      ]);

      if (!activeShift || activeShift.status !== 'OPEN') {
        throw { status: 409, message: 'Este turno já foi encerrado em outra operação simultânea.' };
      }

      const cleanNote = String(observations || '').trim().slice(0, 1000) || null;

      const closedResult = await tx.shift.updateMany({
        where: { id: activeShift.id, openedById: actorId, status: 'OPEN' },
        data: {
          status: 'CLOSED',
          closedAt: now,
          closedById: actorId,
          closingNote: cleanNote
        }
      });

      if (closedResult.count !== 1) {
        throw { status: 409, message: 'Este turno já foi encerrado em outra operação simultânea.' };
      }

      let expectedPix = 0;
      let expectedCredit = 0;
      let expectedDebit = 0;
      let receivedCash = 0;
      let totalChangeGiven = 0;

      const qaShift = await isQaShift(tx, unitId, activeShift.id);
      for (const checkout of activeShift.checkoutRecords) {
        if (isTestOnlyCheckout(checkout) !== qaShift) continue;
        totalChangeGiven += parseFloat(checkout.change || 0);
        for (const payment of checkout.checkoutPaymentRecords) {
          const amt = parseFloat(payment.amount || 0);
          if (payment.method === 'PIX') expectedPix += amt;
          else if (payment.method === 'CREDIT_CARD') expectedCredit += amt;
          else if (payment.method === 'DEBIT_CARD') expectedDebit += amt;
          else if (payment.method === 'CASH') receivedCash += amt;
        }
      }

      const netCashSales = Math.max(0, receivedCash - totalChangeGiven);
      const initialBalance = parseFloat(activeShift.initialBalance || 0);

      let totalWithdrawals = 0;
      let totalFiscalExpenses = 0;
      let totalFloats = 0;
      let totalAdjustments = 0;
      let sangriasCount = 0;
      let nfsCount = 0;

      for (const mov of activeShift.cashMovementRecords) {
        const amt = parseFloat(mov.amount || 0);
        if (mov.kind === 'WITHDRAWAL') {
          totalWithdrawals += amt;
          sangriasCount += 1;
        } else if (mov.kind === 'FISCAL_EXPENSE') {
          totalFiscalExpenses += amt;
          nfsCount += 1;
        } else if (mov.kind === 'FLOAT') {
          totalFloats += amt;
        } else if (mov.kind === 'ADJUSTMENT') {
          totalAdjustments += amt;
        }
      }

      const expectedCashDrawer = Number(
        (initialBalance + totalFloats + totalAdjustments + netCashSales - totalWithdrawals - totalFiscalExpenses).toFixed(2)
      );

      const reconciliations = [
        { method: 'PIX', expected: Number(expectedPix.toFixed(2)), counted: countedPix },
        { method: 'CREDIT_CARD', expected: Number(expectedCredit.toFixed(2)), counted: countedCredit },
        { method: 'DEBIT_CARD', expected: Number(expectedDebit.toFixed(2)), counted: countedDebit },
        { method: 'CASH', expected: expectedCashDrawer, counted: countedCashDrawer }
      ];

      let totalExpectedAll = 0;
      let totalCountedAll = 0;

      for (const rec of reconciliations) {
        totalExpectedAll += rec.expected;
        totalCountedAll += rec.counted;

        await tx.shiftReconciliation.upsert({
          where: {
            shiftId_method: {
              shiftId: activeShift.id,
              method: rec.method
            }
          },
          update: {
            expected: rec.expected,
            counted: rec.counted
          },
          create: {
            shiftId: activeShift.id,
            method: rec.method,
            expected: rec.expected,
            counted: rec.counted
          }
        });
      }

      const divergence = Number((totalCountedAll - totalExpectedAll).toFixed(2));
      const totalCashReported = Number((countedCashDrawer + totalWithdrawals + totalFiscalExpenses).toFixed(2));
      const grandTotalReported = Number((countedPix + countedCredit + countedDebit + totalCashReported).toFixed(2));

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'SHIFT_CLOSED',
          entityType: 'Shift',
          entityId: activeShift.id,
          details: {
            grandTotalReported,
            divergence,
            countedPix,
            countedCredit,
            countedDebit,
            countedCashDrawer,
            totalWithdrawals: Number(totalWithdrawals.toFixed(2)),
            totalFiscalExpenses: Number(totalFiscalExpenses.toFixed(2)),
            sangriasCount,
            nfsCount
          }
        }
      });

      return {
        shiftId: activeShift.id,
        shiftShortCode: activeShift.id.slice(0, 8).toUpperCase(),
        openedByName: activeShift.openedBy?.name || '',
        closedByName: req.user.name,
        initialBalance,
        counts: {
          pix: countedPix,
          credit: countedCredit,
          debit: countedDebit,
          cash: countedCashDrawer
        },
        totalSangrias: Number(totalWithdrawals.toFixed(2)),
        totalNfs: Number(totalFiscalExpenses.toFixed(2)),
        sangriasCount,
        nfsCount,
        totalCashReported,
        grandTotalReported,
        divergence,
        observations: cleanNote || '',
        company: formatCompanyInfo(settings, unit?.name),
        closedAt: now.toISOString()
      };
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('shift_closed', { unitId, shiftId: outcome.shiftId, closedById: actorId });
      if (io.disconnectUser) {
        io.disconnectUser(actorId, 'SHIFT_CLOSED');
      }
    }

    const hasDivergence = Math.abs(outcome.divergence) >= 0.01;
    const divergenceText = hasDivergence
      ? ` Divergência apurada: ${outcome.divergence > 0 ? '+' : ''}${formatCurrencyBrl(outcome.divergence)}.`
      : ' Conciliação sem divergências.';

    await dispatchNotification({
      io,
      unitId,
      category: 'CASH_MOVEMENT',
      severity: hasDivergence ? 'WARNING' : 'INFO',
      title: `Turno #${outcome.shiftShortCode} Encerrado`,
      body: `${outcome.closedByName} encerrou o caixa com total reportado de ${formatCurrencyBrl(outcome.grandTotalReported)}.${divergenceText}`,
      metadata: {
        shiftId: outcome.shiftId,
        grandTotalReported: outcome.grandTotalReported,
        divergence: outcome.divergence
      },
      createdById: actorId,
      targetRoles: ['SUPERVISOR', 'ADMIN'],
      excludeUserId: actorId
    });

    return res.status(200).json({
      success: true,
      ...outcome,
      ...(process.env.STAFF_DIRECT_PRINT_ENABLED === 'true' ? { closePrintGrant: issueClosePrintGrant({ actorId, unitId, shiftId:outcome.shiftId }) } : {})
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao encerrar turno:', error);
    return res.status(500).json({ error: 'Erro interno ao encerrar turno.' });
  }
};
