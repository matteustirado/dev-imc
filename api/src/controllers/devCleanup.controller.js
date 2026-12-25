import prisma from '../config/db.js';
import {cleanupDigest,cleanupProofs,cleanupProofError} from '../services/developerCleanupProof.service.js';
import { deleteQaClosing, inspectQaClosing, isQaUnit } from '../services/qaShift.service.js';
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

function roundQty(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 10000) / 10000;
}

function generateTestCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TST${suffix}`;
}

function computeStockRestorations(movements) {
  const deltaByItem = new Map();
  const deltaByLot = new Map();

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
      deltaByItem.set(mov.inventoryItemId, roundQty((deltaByItem.get(mov.inventoryItemId) || 0) + delta));
    }

    if (mov.inventoryLotId && (mov.kind === 'CONSUMPTION' || mov.kind === 'LOSS')) {
      deltaByLot.set(mov.inventoryLotId, roundQty((deltaByLot.get(mov.inventoryLotId) || 0) + qty));
    }
  }

  return { deltaByItem, deltaByLot };
}

async function restoreReservationsAndMovementsTx(tx, { orderItemIds, stockMovements }) {
  const activeReservations = orderItemIds.length > 0
    ? await tx.stockReservation.findMany({
        where: {
          orderItemId: { in: orderItemIds },
          status: 'RESERVED'
        },
        select: { id: true, inventoryItemId: true, quantity: true }
      })
    : [];

  const reservedToRelease = new Map();
  for (const res of activeReservations) {
    const qty = roundQty(parseFloat(res.quantity || 0));
    if (qty > 0) {
      reservedToRelease.set(
        res.inventoryItemId,
        roundQty((reservedToRelease.get(res.inventoryItemId) || 0) + qty)
      );
    }
  }

  for (const [inventoryItemId, releaseQty] of reservedToRelease.entries()) {
    const item = await tx.inventoryItem.findUnique({
      where: { id: inventoryItemId },
      select: { id: true, reservedStock: true }
    });
    if (item) {
      const nextReserved = roundQty(Math.max(0, parseFloat(item.reservedStock || 0) - releaseQty));
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: { reservedStock: nextReserved }
      });
    }
  }

  if (orderItemIds.length > 0) {
    await tx.stockReservation.deleteMany({
      where: { orderItemId: { in: orderItemIds } }
    });
  }

  const { deltaByItem, deltaByLot } = computeStockRestorations(stockMovements);

  if (orderItemIds.length > 0) {
    await tx.stockMovement.deleteMany({
      where: { orderItemId: { in: orderItemIds } }
    });
  }

  for (const [inventoryItemId, delta] of deltaByItem.entries()) {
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

  for (const [lotId, restoreQty] of deltaByLot.entries()) {
    if (restoreQty <= 0.00001) continue;
    const lot = await tx.inventoryLot.findUnique({
      where: { id: lotId },
      select: { id: true, remainingQty: true, initialQty: true, status: true }
    });
    if (!lot) continue;
    const maxQty = roundQty(parseFloat(lot.initialQty || 0));
    const nextRem = roundQty(Math.min(maxQty > 0 ? maxQty : Infinity, parseFloat(lot.remainingQty || 0) + restoreQty));
    await tx.inventoryLot.update({
      where: { id: lot.id },
      data: {
        remainingQty: nextRem,
        ...(lot.status === 'CONSUMED' && nextRem > 0 ? { status: 'ACTIVE' } : {})
      }
    });
  }

  return {
    releasedReservationsCount: activeReservations.length,
    restoredStockItemsCount: deltaByItem.size,
    restoredLotsCount: deltaByLot.size
  };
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
                  inventoryLotId: true,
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

export const listTestCheckIns = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;
    const unitId = req.user.unitId;

    const testCheckIns = await prisma.checkIn.findMany({
      where: {
        isTest: true,
        shift: { unitId }
      },
      include: {
        player: { select: { id: true, nickname: true, dcode: true, isTest: true } },
        shift: { select: { id: true, status: true } },
        orders: {
          select: {
            id: true,
            totalAmount: true,
            status: true,
            items: {
              select: {
                id: true,
                quantity: true,
                voidedAt: true,
                fulfillmentStatus: true
              }
            }
          }
        },
        _count: {
          select: {
            orders: true,
            checkoutAccountRecords: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 30
    });

    const formatted = testCheckIns.map((ci) => {
      const allItems = ci.orders.flatMap((o) => o.items);
      const pendingItemsCount = allItems.filter((i) => !i.voidedAt && i.fulfillmentStatus === 'PENDING').length;
      const totalConsumed = ci.orders.reduce(
        (sum, o) => sum + (o.status !== 'CANCELLED' ? parseFloat(o.totalAmount || 0) : 0),
        0
      );

      return {
        id: ci.id,
        comandaCode: ci.comandaCode,
        status: ci.status,
        createdAt: ci.createdAt.toISOString(),
        checkoutAt: ci.checkoutAt ? ci.checkoutAt.toISOString() : null,
        guestName: ci.player?.nickname || 'Cliente Teste',
        playerDcode: ci.player?.dcode || '',
        shiftCode: ci.shift?.id?.slice(0, 8).toUpperCase() || '',
        shiftStatus: ci.shift?.status || '',
        ordersCount: ci._count.orders,
        itemsCount: allItems.length,
        pendingItemsCount,
        checkoutsCount: ci._count.checkoutAccountRecords,
        totalConsumed: Number(totalConsumed.toFixed(2))
      };
    });

    return res.json(formatted);
  } catch (error) {
    console.error('[Dev List Test CheckIns Error]', error);
    return res.status(500).json({ error: 'Erro interno ao listar comandas de teste.' });
  }
};

export const createTestCheckIn = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const actor = req.user;
    const rawNickname = String(req.body?.nickname || '').trim().slice(0, 60);
    const nickname = rawNickname || 'Cliente Teste (Homologação)';

    const created = await prisma.$transaction(async (tx) => {
      let activeShift = await tx.shift.findFirst({
        where: { unitId, openedById: actor.id, status: 'OPEN' },
        orderBy: { openedAt: 'desc' }
      });

      if (!activeShift) {
        activeShift = await tx.shift.findFirst({
          where: { unitId, status: 'OPEN' },
          orderBy: { openedAt: 'desc' }
        });
      }

      if (!activeShift) {
        throw {
          status: 400,
          message: 'Abra um caixa na unidade antes de criar uma comanda de teste.'
        };
      }

      let comandaCode = generateTestCode();
      for (let attempt = 0; attempt < 8; attempt++) {
        const exists = await tx.checkIn.findUnique({
          where: { comandaCode },
          select: { id: true }
        });
        if (!exists) break;
        comandaCode = generateTestCode();
      }

      const dcode = `TST-${comandaCode.slice(3)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const player = await tx.player.create({
        data: {
          nickname,
          dcode,
          isTest: true
        }
      });

      const checkIn = await tx.checkIn.create({
        data: {
          comandaCode,
          playerId: player.id,
          shiftId: activeShift.id,
          type: 'STANDARD',
          status: 'OPEN',
          entryPrice: 0,
          entryDiscount: 0,
          isTest: true
        }
      });

      await tx.checkInEvent.create({
        data: {
          checkInId: checkIn.id,
          shiftId: activeShift.id,
          actorId: actor.id,
          kind: 'OPENED',
          note: 'Comanda de teste criada via Console DEV'
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'DEV_TEST_CHECKIN_CREATED',
          entityType: 'CheckIn',
          entityId: checkIn.id,
          details: {
            comandaCode,
            playerId: player.id,
            nickname,
            shiftId: activeShift.id
          }
        }
      });

      return { checkIn, player, shiftId: activeShift.id };
    });

    const io = req.app.get('io');
    emitToUnit(io, unitId, 'new_checkin', {
      source: 'dev_test',
      checkInId: created.checkIn.id
    });

    return res.status(201).json({
      success: true,
      checkIn: {
        id: created.checkIn.id,
        comandaCode: created.checkIn.comandaCode,
        guestName: created.player.nickname,
        playerDcode: created.player.dcode,
        status: created.checkIn.status
      }
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Dev Create Test CheckIn Error]', error);
    return res.status(500).json({ error: 'Erro interno ao criar comanda de teste.' });
  }
};

export const deleteTestCheckIn = async (req, res) => {
  try {
    if (!assertDeveloper(req, res)) return;

    const unitId = req.user.unitId;
    const actor = req.user;
    const { id } = req.params;

    const result = await prisma.$transaction(async (tx) => {
      const checkIn = await tx.checkIn.findFirst({
        where: {
          id,
          isTest: true,
          shift: { unitId }
        },
        include: {
          player: { select: { id: true, isTest: true, nickname: true } },
          locker: { select: { id: true, number: true } },
          wristband: { select: { id: true, number: true } },
          checkoutAccountRecords: {
            select: {
              id: true,
              checkoutId: true,
              total: true
            }
          },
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
                      inventoryLotId: true,
                      kind: true,
                      quantity: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      if (!checkIn) {
        throw { status: 404, message: 'Comanda de teste não encontrada nesta unidade.' };
      }

      const orderIds = checkIn.orders.map((o) => o.id);
      const orderItems = checkIn.orders.flatMap((o) => o.items);
      const orderItemIds = orderItems.map((i) => i.id);
      const stockMovements = orderItems.flatMap((i) => i.stockMovementRecords);

      const stockStats = await restoreReservationsAndMovementsTx(tx, {
        orderItemIds,
        stockMovements
      });

      await tx.djQueueItem.deleteMany({
        where: {
          OR: [
            { checkInId: checkIn.id },
            ...(orderIds.length > 0 ? [{ orderId: { in: orderIds } }] : []),
            ...(orderItemIds.length > 0 ? [{ orderItemId: { in: orderItemIds } }] : [])
          ]
        }
      });

      if (orderItemIds.length > 0) {
        await tx.orderItem.deleteMany({
          where: { orderId: { in: orderIds } }
        });
      }

      if (orderIds.length > 0) {
        await tx.order.deleteMany({
          where: { checkInId: checkIn.id }
        });
      }

      await tx.couponRedemption.deleteMany({ where: { checkInId: checkIn.id } });

      let deletedCheckoutsCount = 0;
      const checkoutIds = [...new Set(checkIn.checkoutAccountRecords.map((a) => a.checkoutId))];

      await tx.checkoutAccount.deleteMany({ where: { checkInId: checkIn.id } });

      for (const checkoutId of checkoutIds) {
        const remainingAccounts = await tx.checkoutAccount.count({
          where: { checkoutId }
        });
        if (remainingAccounts === 0) {
          await tx.couponRedemption.deleteMany({ where: { checkoutId } });
          await tx.checkoutPayment.deleteMany({ where: { checkoutId } });
          await tx.checkout.delete({ where: { id: checkoutId } });
          deletedCheckoutsCount += 1;
        }
      }

      await tx.checkInEvent.deleteMany({ where: { checkInId: checkIn.id } });
      await tx.incident.deleteMany({ where: { checkInId: checkIn.id } });

      const linkedCoupons = await tx.coupon.findMany({
        where: { linkedCheckInId: checkIn.id },
        select: { id: true }
      });

      if (linkedCoupons.length > 0) {
        await tx.coupon.updateMany({
          where: { id: { in: linkedCoupons.map((c) => c.id) } },
          data: { linkedCheckInId: null, isUsed: false }
        });
      }

      await tx.checkIn.delete({
        where: { id: checkIn.id }
      });

      if (checkIn.lockerId) {
        const stillInUse = await tx.checkIn.count({
          where: { lockerId: checkIn.lockerId, status: 'OPEN' }
        });
        if (stillInUse === 0) {
          await tx.locker.update({
            where: { id: checkIn.lockerId },
            data: { status: 'AVAILABLE' }
          });
        }
      }

      if (checkIn.wristbandId) {
        const stillInUse = await tx.checkIn.count({
          where: { wristbandId: checkIn.wristbandId, status: 'OPEN' }
        });
        if (stillInUse === 0) {
          await tx.wristband.update({
            where: { id: checkIn.wristbandId },
            data: { status: 'AVAILABLE' }
          });
        }
      }

      let deletedTestPlayer = false;
      if (checkIn.player?.isTest) {
        const [otherCheckIns, otherIncidents] = await Promise.all([
          tx.checkIn.count({ where: { playerId: checkIn.player.id } }),
          tx.incident.count({ where: { playerId: checkIn.player.id } })
        ]);
        if (otherCheckIns === 0 && otherIncidents === 0) {
          await tx.player.delete({ where: { id: checkIn.player.id } });
          deletedTestPlayer = true;
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId: actor.id,
          action: 'DEV_TEST_CHECKIN_DELETED',
          entityType: 'CheckIn',
          entityId: checkIn.id,
          details: {
            comandaCode: checkIn.comandaCode,
            deletedOrders: orderIds.length,
            deletedOrderItems: orderItemIds.length,
            deletedCheckouts: deletedCheckoutsCount,
            releasedReservations: stockStats.releasedReservationsCount,
            restoredStockItems: stockStats.restoredStockItemsCount,
            restoredLots: stockStats.restoredLotsCount,
            deletedTestPlayer
          }
        }
      });

      return {
        comandaCode: checkIn.comandaCode,
        deletedOrders: orderIds.length,
        deletedCheckoutsCount,
        restoredStockItemsCount: stockStats.restoredStockItemsCount,
        releasedReservationsCount: stockStats.releasedReservationsCount,
        deletedTestPlayer
      };
    });

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    emitToUnit(io, unitId, 'new_checkin', { source: 'dev_test_cleanup' });
    emitToUnit(io, unitId, 'bar_queue_updated', { source: 'dev_test_cleanup', stations: ['SOFT', 'PREP'] });
    emitToUnit(io, unitId, 'stock_updated', { source: 'dev_test_cleanup' });
    emitToUnit(io, unitId, 'lockers_updated', { source: 'dev_test_cleanup' });

    return res.json({
      success: true,
      summary: `Comanda de teste ${result.comandaCode} removida sem sobras (${result.deletedOrders} pedido(s), ${result.deletedCheckoutsCount} checkout(s), ${result.restoredStockItemsCount} insumo(s) restaurado(s)${result.deletedTestPlayer ? ' e cliente descartável excluído' : ''}).`
    });
  } catch (error) {
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[Dev Delete Test CheckIn Error]', error);
    return res.status(500).json({ error: 'Erro interno ao excluir comanda de teste.' });
  }
};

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
    const { deltaByItem } = computeStockRestorations(allMovements);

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

    if (checkIn._count.incidents > 0) blockers.push('Comanda com ocorrência registrada não pode ser excluída manualmente.');
    return res.json({
      canDelete: blockers.length === 0,
      blockers,
      confirmToken: checkIn.comandaCode,
      previewToken: blockers.length ? null : cleanupProofs.issue(req.user,'checkin',checkIn.id,cleanupDigest('checkin',checkIn,linkedCouponsCount)),
      checkIn: {
        id: checkIn.id,
        comandaCode: checkIn.comandaCode,
        status: checkIn.status,
        type: checkIn.type,
        isTest: Boolean(checkIn.isTest),
        createdAt: checkIn.createdAt,
        entryPrice: Number(parseFloat(checkIn.entryPrice || 0).toFixed(2)),
        playerName: checkIn.player?.nickname || 'Cliente',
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
        stockItemsToRestore: deltaByItem.size,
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
              status: true,
              totalAmount: true,
              items: {
                select: {
                  id: true,
                  quantity: true,
                  stockMovementRecords: {
                    select: {
                      id: true,
                      inventoryItemId: true,
                      inventoryLotId: true,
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
              checkoutAccountRecords: true,
              orders: true,
              incidents: true,
              checkInEventRecords: true,
              couponRedemptionRecords: true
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

      if (checkIn._count.incidents > 0) throw {status:409,message:'Comanda com ocorrência registrada não pode ser excluída manualmente.'};
      const linkedCouponsCount = await tx.coupon.count({where:{linkedCheckInId:checkIn.id}});
      if(!cleanupProofs.consume(actor,'checkin',id,req.body?.previewToken,cleanupDigest('checkin',checkIn,linkedCouponsCount)))throw cleanupProofError();
      const orderIds = checkIn.orders.map((o) => o.id);
      const orderItems = checkIn.orders.flatMap((o) => o.items);
      const orderItemIds = orderItems.map((i) => i.id);
      const stockMovements = orderItems.flatMap((i) => i.stockMovementRecords);

      const stockStats = await restoreReservationsAndMovementsTx(tx, {
        orderItemIds,
        stockMovements
      });

      await tx.djQueueItem.deleteMany({
        where: {
          OR: [
            { checkInId: checkIn.id },
            ...(orderIds.length > 0 ? [{ orderId: { in: orderIds } }] : []),
            ...(orderItemIds.length > 0 ? [{ orderItemId: { in: orderItemIds } }] : [])
          ]
        }
      });

      if (orderItemIds.length > 0) {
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
            backupReference:req.body.backupReference,
            backupVerification:'DECLARADO_PELO_DEV',
            deletedOrders: orderIds.length,
            deletedOrderItems: orderItemIds.length,
            releasedReservations: stockStats.releasedReservationsCount,
            restoredStockItems: stockStats.restoredStockItemsCount,
            restoredLots: stockStats.restoredLotsCount,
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
        hadStockChanges: stockStats.restoredStockItemsCount > 0 || stockStats.releasedReservationsCount > 0,
        hadCouponChanges: linkedCoupons.length > 0 || revertedClaimsCount > 0,
        releasedLocker,
        releasedWristband
      };
    },{isolationLevel:'Serializable'});

    invalidatePublicSiteCache();

    const io = req.app.get('io');
    emitToUnit(io, unitId, 'new_checkin', { source: 'dev_cleanup', checkInId: result.checkInId });
    emitToUnit(io, unitId, 'lockers_updated', { source: 'dev_cleanup' });
    if (result.hadStockChanges) {
      emitToUnit(io, unitId, 'stock_updated', { source: 'dev_cleanup' });
      emitToUnit(io, unitId, 'bar_queue_updated', { source: 'dev_cleanup', stations: ['SOFT', 'PREP'] });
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

    if(shift._count.cashMovementRecords>0||shift._count.shiftReconciliationRecords>0)blockers.push('O caixa possui movimentação financeira ou conciliação e não pode ser excluído.');
    const shiftCode = shift.id.slice(0, 8).toUpperCase();

    return res.json({
      canDelete: blockers.length === 0,
      blockers,
      confirmToken: shiftCode,
      previewToken: blockers.length ? null : cleanupProofs.issue(req.user,'shift',shift.id,cleanupDigest('shift',shift)),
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

      if(shift._count.cashMovementRecords>0||shift._count.shiftReconciliationRecords>0)throw {status:409,message:'Caixa com movimentação financeira ou conciliação não pode ser excluído.'};
      if(!cleanupProofs.consume(actor,'shift',id,req.body?.previewToken,cleanupDigest('shift',shift)))throw cleanupProofError();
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
            backupReference:req.body.backupReference,
            backupVerification:'DECLARADO_PELO_DEV',
            deletedCashMovements: deletedMovements.count,
            deletedReconciliations: deletedReconciliations.count
          }
        }
      });

      return {
        shiftId: shift.id,
        shiftCode: shortCode
      };
    },{isolationLevel:'Serializable'});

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

export const getQaShiftAvailability = async (req, res) => {
  if (!assertDeveloper(req, res)) return;
  try {
    return res.json({ enabled: await isQaUnit(prisma, req.user.unitId) });
  } catch (error) {
    console.error('[DEV QA Shift Availability]', error);
    return res.status(500).json({ error: 'Falha ao consultar homologação.' });
  }
};

export const previewQaClosingDeletion = async (req, res) => {
  if (!assertDeveloper(req, res)) return;
  try {
    const unitId = req.user.unitId;
    if (!await isQaUnit(prisma, unitId)) return res.json({ enabled: false });
    const id = String(req.params.identifier || '').trim().toUpperCase();
    const preview = await inspectQaClosing(prisma, unitId, id);
    return res.json({ ...preview, enabled: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('[DEV QA Closing Preview]', error);
    return res.status(500).json({ error: 'Falha ao inspecionar fechamento de teste.' });
  }
};

export const removeQaClosing = async (req, res) => {
  if (!assertDeveloper(req, res)) return;
  const unitId = req.user.unitId;
  try {
    const result = await deleteQaClosing(prisma, {
      unitId,
      actorId: req.user.id,
      id: String(req.params.id || '').trim().toUpperCase(),
      confirmCode: String(req.body?.confirmCode || '').trim().toUpperCase(),
      reason: String(req.body?.reason || '').trim()
    });
    emitToUnit(req.app.get('io'), unitId, 'qa_closing_removed', { shiftId: result.id });
    return res.json({ ...result, success: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('[DEV QA Closing Delete]', error);
    return res.status(500).json({ error: 'Falha ao excluir fechamento de teste.' });
  }
};
