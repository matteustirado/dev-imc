import prisma from '../config/db.js';
import { invalidatePublicSiteCache } from './publicSite.controller.js';

function emitToUnit(io, unitId, event, payload = {}) {
  if (!io) return;
  if (typeof io.toUnit === 'function') {
    io.toUnit(unitId, event, payload);
  } else {
    io.emit(event, { unitId, ...payload });
  }
}

function assertDeveloper(req, res) {
  if (!req.user || req.user.role !== 'DEVELOPER') {
    res.status(403).json({ error: 'Acesso restrito exclusivamente a desenvolvedores.' });
    return false;
  }
  return true;
}

function computeStockRestorations(movements) {
  const deltaByItem = new Map();

  for (const mov of movements) {
    const qty = Math.abs(Number(mov.quantity || 0));
    if (!qty || !mov.inventoryItemId) continue;

    let delta = 0;
    if (mov.kind === 'CONSUMPTION' || mov.kind === 'LOSS') {
      delta = qty;
    } else if (mov.kind === 'REVERSAL' || mov.kind === 'RECEIPT') {
      delta = -qty;
    }

    if (delta !== 0) {
      deltaByItem.set(mov.inventoryItemId, (deltaByItem.get(mov.inventoryItemId) || 0) + delta);
    }
  }

  return deltaByItem;
}

async function resolveCheckInByIdentifier(unitId, rawIdentifier) {
  const clean = String(rawIdentifier || '').trim();
  if (!clean) return null;

  return prisma.checkIn.findFirst({
    where: {
      shift: { unitId },
      OR: [
        { id: clean },
        { comandaCode: clean.toUpperCase() },
        { comandaCode: clean }
      ]
    },
    include: {
      player: true,
      locker: { select: { id: true, number: true, status: true } },
      wristband: { select: { id: true, number: true, status: true } },
      shift: {
        select: {
          id: true,
          unitId: true,
          status: true,
          posTerminal: true,
          openedAt: true,
          openedBy: { select: { name: true } }
        }
      },
      orders: {
        select: {
          id: true,
          totalAmount: true,
          status: true,
          items: {
            select: {
              id: true,
              quantity: true,
              stockMovementRecords: {
                select: {
                  id: true,
                  inventoryItemId: true,
                  kind: true,
                  quantity: true
                }
              }
            }
          }
        }
      },
      _count: {
        select: {
          orders: true,
          incidents: true,
          checkInEventRecords: true,
          checkoutAccountRecords: true,
          couponRedemptionRecords: true
        }
      }
    }
  });
}

async function resolveShiftByIdentifier(unitId, rawIdentifier) {
  const clean = String(rawIdentifier || '').trim();
  if (!clean) return { shift: null, ambiguous: false };

  const include = {
    openedBy: { select: { id: true, name: true, username: true } },
    _count: {
      select: {
        checkIns: true,
        orders: true,
        checkInEventRecords: true,
        checkoutRecords: true,
        cashMovementRecords: true,
        shiftReconciliationRecords: true
      }
    }
  };

  const exact = await prisma.shift.findFirst({
    where: { id: clean, unitId },
    include
  });

  if (exact) {
    return { shift: exact, ambiguous: false };
  }

  if (clean.length < 8) {
    return { shift: null, ambiguous: false };
  }

  const matches = await prisma.shift.findMany({
    where: {
      unitId,
      id: { startsWith: clean.toLowerCase() }
    },
    include,
    take: 2
  });

  if (matches.length === 1) {
    return { shift: matches[0], ambiguous: false };
  }

  return { shift: null, ambiguous: matches.length > 1 };
}

export const previewCheckInDeletion = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const identifier = String(req.params.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ error: 'Informe o ID ou código da comanda.' });
    }

    const checkIn = await resolveCheckInByIdentifier(unitId, identifier);
    if (!checkIn) {
      return res.status(404).json({ error: 'Comanda não encontrada nesta unidade.' });
    }

    const linkedCouponsCount = await prisma.coupon.count({
      where: { linkedCheckInId: checkIn.id }
    });

    const allItems = checkIn.orders.flatMap((order) => order.items);
    const allMovements = allItems.flatMap((item) => item.stockMovementRecords);
    const stockRestorations = computeStockRestorations(allMovements);

    const blockers = [];
    if (checkIn.status !== 'OPEN') {
      blockers.push(`A comanda está com status "${checkIn.status}" (apenas comandas OPEN podem ser excluídas).`);
    }
    if (checkIn.shift?.status !== 'OPEN') {
      blockers.push('O caixa vinculado a esta comanda já está fechado.');
    }
    if (checkIn._count.checkoutAccountRecords > 0) {
      blockers.push('Esta comanda já possui registro financeiro em checkout.');
    }

    return res.json({
      canDelete: blockers.length === 0,
      blockers,
      confirmToken: checkIn.comandaCode,
      checkIn: {
        id: checkIn.id,
        comandaCode: checkIn.comandaCode,
        status: checkIn.status,
        type: checkIn.type,
        createdAt: checkIn.createdAt,
        entryPrice: Number(parseFloat(checkIn.entryPrice || 0).toFixed(2)),
        playerName: checkIn.player?.name || checkIn.player?.fullName || 'Cliente',
        lockerNumber: checkIn.locker?.number || null,
        wristbandNumber: checkIn.wristband?.number || null,
        shiftId: checkIn.shift?.id || checkIn.shiftId,
        shiftCode: (checkIn.shift?.id || checkIn.shiftId).slice(0, 8),
        shiftStatus: checkIn.shift?.status || 'UNKNOWN',
        shiftOpenedBy: checkIn.shift?.openedBy?.name || 'Operador'
      },
      impact: {
        ordersCount: checkIn._count.orders,
        orderItemsCount: allItems.length,
        stockMovementsCount: allMovements.length,
        stockItemsToRestore: stockRestorations.size,
        eventsCount: checkIn._count.checkInEventRecords,
        incidentsCount: checkIn._count.incidents,
        couponRedemptionsCount: checkIn._count.couponRedemptionRecords,
        linkedCouponsCount,
        checkoutAccountsCount: checkIn._count.checkoutAccountRecords
      }
    });
  } catch (error) {
    console.error('[Dev Cleanup Preview CheckIn Error]', error);
    return res.status(500).json({ error: 'Erro interno ao inspecionar comanda.' });
  }
};

export const deleteOpenCheckIn = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const confirmCode = String(req.body?.confirmCode || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (reason.length < 5 || reason.length > 300) {
      return res.status(400).json({ error: 'Informe um motivo entre 5 e 300 caracteres.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const checkIn = await tx.checkIn.findFirst({
        where: {
          id,
          shift: { unitId }
        },
        include: {
          locker: { select: { id: true, number: true } },
          wristband: { select: { id: true, number: true } },
          shift: { select: { id: true, status: true } },
          orders: {
            select: {
              id: true,
              items: {
                select: {
                  id: true,
                  stockMovementRecords: {
                    select: {
                      id: true,
                      inventoryItemId: true,
                      kind: true,
                      quantity: true
                    }
                  }
                }
              }
            }
          },
          _count: {
            select: {
              checkoutAccountRecords: true
            }
          }
        }
      });

      if (!checkIn) {
        throw { status: 404, message: 'Comanda não encontrada nesta unidade.' };
      }

      const matchesConfirm =
        confirmCode.toUpperCase() === checkIn.comandaCode.toUpperCase() ||
        confirmCode === checkIn.id;

      if (!matchesConfirm) {
        throw {
          status: 400,
          message: `Confirmação inválida. Digite exatamente "${checkIn.comandaCode}".`
        };
      }

      if (checkIn.status !== 'OPEN') {
        throw { status: 409, message: 'Apenas comandas abertas (OPEN) podem ser excluídas.' };
      }

      if (checkIn.shift.status !== 'OPEN') {
        throw { status: 409, message: 'Não é permitido excluir comanda de caixa já fechado.' };
      }

      if (checkIn._count.checkoutAccountRecords > 0) {
        throw { status: 409, message: 'Comanda vinculada a checkout finalizado não pode ser excluída.' };
      }

      const orderIds = checkIn.orders.map((o) => o.id);
      const orderItems = checkIn.orders.flatMap((o) => o.items);
      const orderItemIds = orderItems.map((i) => i.id);
      const stockMovements = orderItems.flatMap((i) => i.stockMovementRecords);
      const stockRestorations = computeStockRestorations(stockMovements);

      if (orderItemIds.length > 0) {
        await tx.stockMovement.deleteMany({
          where: { orderItemId: { in: orderItemIds } }
        });

        for (const [inventoryItemId, delta] of stockRestorations.entries()) {
          if (delta > 0.00001) {
            await tx.inventoryItem.update({
              where: { id: inventoryItemId },
              data: { currentStock: { increment: delta } }
            });
          } else if (delta < -0.00001) {
            await tx.inventoryItem.update({
              where: { id: inventoryItemId },
              data: { currentStock: { decrement: Math.abs(delta) } }
            });
          }
        }

        await tx.orderItem.deleteMany({
          where: { orderId: { in: orderIds } }
        });
      }

      if (orderIds.length > 0) {
        await tx.order.deleteMany({
          where: { checkInId: checkIn.id }
        });
      }

      await tx.checkInEvent.deleteMany({ where: { checkInId: checkIn.id } });
      await tx.incident.deleteMany({ where: { checkInId: checkIn.id } });
      await tx.couponRedemption.deleteMany({ where: { checkInId: checkIn.id } });

      const linkedCoupons = await tx.coupon.findMany({
        where: { linkedCheckInId: checkIn.id },
        select: { id: true }
      });

      const couponIdsToRevert = new Set(linkedCoupons.map((c) => c.id));
      if (checkIn.couponId) {
        couponIdsToRevert.add(checkIn.couponId);
      }

      if (linkedCoupons.length > 0) {
        await tx.coupon.updateMany({
          where: { id: { in: linkedCoupons.map((c) => c.id) } },
          data: { linkedCheckInId: null, isUsed: false }
        });
      }

      let revertedClaimsCount = 0;
      if (couponIdsToRevert.size > 0) {
        const revertedClaims = await tx.clientVoucherClaim.updateMany({
          where: {
            unitId,
            issuedCouponId: { in: Array.from(couponIdsToRevert) },
            status: 'USED'
          },
          data: {
            status: 'ACTIVE',
            usedAt: null
          }
        });
        revertedClaimsCount = revertedClaims.count;
      }

      await tx.checkIn.delete({
        where: { id: checkIn.id }
      });

      let releasedLocker = null;
      if (checkIn.lockerId) {
        const stillInUse = await tx.checkIn.count({
          where: { lockerId: checkIn.lockerId, status: 'OPEN' }
        });
        if (stillInUse === 0) {
          await tx.locker.update({
            where: { id: checkIn.lockerId },
            data: { status: 'AVAILABLE' }
          });
          releasedLocker = checkIn.locker?.number || checkIn.lockerId;
        }
      }

      let releasedWristband = null;
      if (checkIn.wristbandId) {
        const stillInUse = await tx.checkIn.count({
          where: { wristbandId: checkIn.wristbandId, status: 'OPEN' }
        });
        if (stillInUse === 0) {
          await tx.wristband.update({
            where: { id: checkIn.wristbandId },
            data: { status: 'AVAILABLE' }
          });
          releasedWristband = checkIn.wristband?.number || checkIn.wristbandId;
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'DEV_CHECKIN_DELETED',
          entityType: 'CheckIn',
          entityId: checkIn.id,
          details: {
            comandaCode: checkIn.comandaCode,
            shiftId: checkIn.shift.id,
            reason,
            deletedOrders: orderIds.length,
            deletedOrderItems: orderItemIds.length,
            restoredStockItems: stockRestorations.size,
            revertedCoupons: linkedCoupons.length,
            revertedClaims: revertedClaimsCount,
            releasedLocker,
            releasedWristband
          }
        }
      });

      return {
        checkInId: checkIn.id,
        comandaCode: checkIn.comandaCode,
        hadStockChanges: stockRestorations.size > 0,
        hadCouponChanges: linkedCoupons.length > 0 || revertedClaimsCount > 0,
        releasedLocker,
        releasedWristband
      };
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    emitToUnit(io, unitId, 'new_checkin', { source: 'dev_cleanup', checkInId: result.checkInId });
    emitToUnit(io, unitId, 'lockers_updated', { source: 'dev_cleanup' });
    if (result.hadStockChanges) {
      emitToUnit(io, unitId, 'stock_updated', { source: 'dev_cleanup' });
    }
    if (result.hadCouponChanges) {
      emitToUnit(io, unitId, 'vouchers_updated', { source: 'dev_cleanup' });
    }

    return res.json({
      success: true,
      summary: `Comanda ${result.comandaCode} excluída permanentemente.${result.releasedLocker ? ` Armário ${result.releasedLocker} liberado.` : ''}${result.releasedWristband ? ` Pulseira ${result.releasedWristband} liberada.` : ''}`
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Dev Cleanup Delete CheckIn Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir comanda.' });
  }
};

export const previewShiftDeletion = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const identifier = String(req.params.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ error: 'Informe o ID do caixa (ou os 8 primeiros caracteres).' });
    }

    const { shift, ambiguous } = await resolveShiftByIdentifier(unitId, identifier);
    if (ambiguous) {
      return res.status(409).json({
        error: 'Mais de um caixa corresponde a este prefixo. Cole o UUID completo.'
      });
    }
    if (!shift) {
      return res.status(404).json({ error: 'Caixa não encontrado nesta unidade.' });
    }

    const blockers = [];
    if (shift.status !== 'OPEN') {
      blockers.push(`O caixa está com status "${shift.status}" (apenas caixas OPEN podem ser excluídos).`);
    }
    if (shift._count.checkoutRecords > 0) {
      blockers.push(`Existem ${shift._count.checkoutRecords} checkout(s) finalizado(s) neste caixa.`);
    }
    if (shift._count.checkIns > 0) {
      blockers.push(`Existem ${shift._count.checkIns} comanda(s) vinculada(s) a este caixa. Exclua as comandas de teste primeiro.`);
    }
    if (shift._count.orders > 0) {
      blockers.push(`Existem ${shift._count.orders} pedido(s) vinculado(s) a este caixa.`);
    }
    if (shift._count.checkInEventRecords > 0) {
      blockers.push(`Existem ${shift._count.checkInEventRecords} evento(s) de movimentação de comanda vinculados a este caixa.`);
    }

    const shiftCode = shift.id.slice(0, 8).toUpperCase();

    return res.json({
      canDelete: blockers.length === 0,
      blockers,
      confirmToken: shiftCode,
      shift: {
        id: shift.id,
        code: shiftCode,
        status: shift.status,
        posTerminal: shift.posTerminal || 'Padrão',
        initialBalance: Number(parseFloat(shift.initialBalance || 0).toFixed(2)),
        openedAt: shift.openedAt,
        openedByName: shift.openedBy?.name || 'Operador'
      },
      impact: {
        checkInsCount: shift._count.checkIns,
        ordersCount: shift._count.orders,
        checkoutsCount: shift._count.checkoutRecords,
        checkInEventsCount: shift._count.checkInEventRecords,
        cashMovementsCount: shift._count.cashMovementRecords,
        reconciliationsCount: shift._count.shiftReconciliationRecords
      }
    });
  } catch (error) {
    console.error('[Dev Cleanup Preview Shift Error]', error);
    return res.status(500).json({ error: 'Erro interno ao inspecionar caixa.' });
  }
};

export const deleteOpenShift = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;
    const confirmCode = String(req.body?.confirmCode || '').trim();
    const reason = String(req.body?.reason || '').trim();

    if (reason.length < 5 || reason.length > 300) {
      return res.status(400).json({ error: 'Informe um motivo entre 5 e 300 caracteres.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const shift = await tx.shift.findFirst({
        where: { id, unitId },
        include: {
          _count: {
            select: {
              checkIns: true,
              orders: true,
              checkInEventRecords: true,
              checkoutRecords: true,
              cashMovementRecords: true,
              shiftReconciliationRecords: true
            }
          }
        }
      });

      if (!shift) {
        throw { status: 404, message: 'Caixa não encontrado nesta unidade.' };
      }

      const shortCode = shift.id.slice(0, 8).toUpperCase();
      const matchesConfirm =
        confirmCode.toUpperCase() === shortCode ||
        confirmCode === shift.id;

      if (!matchesConfirm) {
        throw {
          status: 400,
          message: `Confirmação inválida. Digite exatamente "${shortCode}".`
        };
      }

      if (shift.status !== 'OPEN') {
        throw { status: 409, message: 'Apenas caixas abertos (OPEN) podem ser excluídos.' };
      }

      if (
        shift._count.checkoutRecords > 0 ||
        shift._count.checkIns > 0 ||
        shift._count.orders > 0 ||
        shift._count.checkInEventRecords > 0
      ) {
        throw {
          status: 409,
          message: 'O caixa ainda possui comandas, pedidos ou checkouts vinculados e não pode ser excluído.'
        };
      }

      const deletedMovements = await tx.cashMovement.deleteMany({
        where: { shiftId: shift.id }
      });

      const deletedReconciliations = await tx.shiftReconciliation.deleteMany({
        where: { shiftId: shift.id }
      });

      await tx.shift.delete({
        where: { id: shift.id }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'DEV_SHIFT_DELETED',
          entityType: 'Shift',
          entityId: shift.id,
          details: {
            shiftCode: shortCode,
            posTerminal: shift.posTerminal,
            openedAt: shift.openedAt,
            reason,
            deletedCashMovements: deletedMovements.count,
            deletedReconciliations: deletedReconciliations.count
          }
        }
      });

      return {
        shiftId: shift.id,
        shiftCode: shortCode
      };
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    emitToUnit(io, unitId, 'shift_closed', {
      shiftId: result.shiftId,
      closedById: actor.id,
      source: 'dev_cleanup'
    });

    return res.json({
      success: true,
      summary: `Caixa aberto #${result.shiftCode} excluído permanentemente.`
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Dev Cleanup Delete Shift Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir caixa.' });
  }
};
