import {
  roundQty,
  roundMoney,
  baseQtyToStockQty
} from './procurementEngine.service.js';
import { getItemCostPerBaseUnit } from './recipeEngine.service.js';

const EPSILON = 0.0001;

export const SELLABLE_RECIPE_INCLUDE = {
  versions: {
    where: { isCurrent: true },
    take: 1,
    include: {
      components: {
        include: {
          inventoryItem: true,
          subRecipe: {
            include: {
              outputInventoryItem: true,
              versions: {
                where: { isCurrent: true },
                take: 1,
                include: {
                  components: {
                    include: { inventoryItem: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
};

function sortById(a, b) {
  return String(a.inventoryItemId).localeCompare(String(b.inventoryItemId));
}

async function resolveProductRequirementsTx(tx, { unitId, product, soldQuantity }) {
  const qtySold = Number(soldQuantity || 0);
  if (!product || qtySold <= 0) {
    return {
      requirements: [],
      recipeVersionId: null,
      costSource: null
    };
  }

  const activeRecipe = product.recipeRecords ? product.recipeRecords[0] : await tx.recipe.findFirst({
    where: { unitId, productId: product.id, isActive: true, isDraft: false },
    orderBy: { id: 'asc' },
    include: SELLABLE_RECIPE_INCLUDE
  });

  const currentVersion = activeRecipe?.versions?.[0] || null;
  const recipeComponents = currentVersion?.components || [];

  if (currentVersion && recipeComponents.length > 0) {
    const yieldQty = parseFloat(currentVersion.yieldQty || 1) > 0
      ? parseFloat(currentVersion.yieldQty)
      : 1;
    const multiplier = qtySold / yieldQty;
    const aggregated = new Map();

    const addRequirement = (invItem, baseQty) => {
      if (!invItem || !(baseQty > 0)) return;
      const stockQty = baseQtyToStockQty(baseQty, invItem);
      if (!(stockQty > 0)) return;

      const prev = aggregated.get(invItem.id);
      if (prev) {
        prev.stockQty = roundQty(prev.stockQty + stockQty);
        prev.baseQty = roundQty(prev.baseQty + baseQty);
      } else {
        aggregated.set(invItem.id, {
          inventoryItemId: invItem.id,
          stockQty,
          baseQty,
          fromBaseUnit: true
        });
      }
    };

    for (const comp of recipeComponents) {
      const compBaseQty = roundQty(parseFloat(comp.quantity || 0) * multiplier);
      if (!(compBaseQty > 0)) continue;

      if (comp.inventoryItem) {
        addRequirement(comp.inventoryItem, compBaseQty);
      } else if (comp.subRecipe?.outputInventoryItem) {
        addRequirement(comp.subRecipe.outputInventoryItem, compBaseQty);
      } else if (comp.subRecipe?.versions?.[0]?.components?.length > 0) {
        const subVersion = comp.subRecipe.versions[0];
        const subYield = parseFloat(subVersion.yieldQty || 1) > 0
          ? parseFloat(subVersion.yieldQty)
          : 1;
        const subFactor = compBaseQty / subYield;
        for (const subComp of subVersion.components) {
          if (!subComp.inventoryItem) continue;
          const nestedBaseQty = roundQty(parseFloat(subComp.quantity || 0) * subFactor);
          addRequirement(subComp.inventoryItem, nestedBaseQty);
        }
      }
    }

    if (aggregated.size > 0) {
      return {
        requirements: Array.from(aggregated.values()).sort(sortById),
        recipeVersionId: currentVersion.id,
        costSource: 'RECIPE_VERSION'
      };
    }
  }

  const stockComponents = product.productStockComponentRecords
    ? product.productStockComponentRecords
    : await tx.productStockComponent.findMany({
        where: { productId: product.id }
      });

  if (stockComponents.length === 0) {
    return {
      requirements: [],
      recipeVersionId: currentVersion?.id || null,
      costSource: null
    };
  }

  const aggregated = new Map();
  for (const comp of stockComponents) {
    const stockQty = roundQty(parseFloat(comp.quantity || 0) * qtySold);
    if (!(stockQty > 0)) continue;
    const prev = aggregated.get(comp.inventoryItemId);
    if (prev) {
      prev.stockQty = roundQty(prev.stockQty + stockQty);
    } else {
      aggregated.set(comp.inventoryItemId, {
        inventoryItemId: comp.inventoryItemId,
        stockQty,
        baseQty: null,
        fromBaseUnit: false
      });
    }
  }

  return {
    requirements: Array.from(aggregated.values()).sort(sortById),
    recipeVersionId: currentVersion?.id || null,
    costSource: 'STOCK_COMPONENT'
  };
}

export async function getCatalogStockLimits(tx, { unitId, products, now = new Date() }) {
  const plans = await Promise.all(products.map(async (product) => ({
    id: product.id,
    ...(await resolveProductRequirementsTx(tx, { unitId, product, soldQuantity: 1 }))
  })));
  const itemIds = [...new Set(plans.flatMap(({ requirements }) => requirements.map((entry) => entry.inventoryItemId)))];
  if (!itemIds.length) return new Map();

  const [items, lots] = await Promise.all([
    tx.inventoryItem.findMany({
      where: { unitId, id: { in: itemIds }, isActive: true, isDraft: false },
      select: { id: true, currentStock: true, reservedStock: true, isPreparedItem: true, requiresValidityLabel: true }
    }),
    tx.inventoryLot.findMany({
      where: { unitId, inventoryItemId: { in: itemIds }, status: 'ACTIVE', remainingQty: { gt: 0 } },
      select: { inventoryItemId: true, remainingQty: true, expiresAt: true }
    })
  ]);

  const lotTotals = new Map();
  for (const lot of lots) {
    const totals = lotTotals.get(lot.inventoryItemId) || { valid: 0, expired: 0 };
    const bucket = new Date(lot.expiresAt) > now ? 'valid' : 'expired';
    totals[bucket] = roundQty(totals[bucket] + Number(lot.remainingQty));
    lotTotals.set(lot.inventoryItemId, totals);
  }

  const availableById = new Map(items.map((item) => {
    const current = Number(item.currentStock);
    const reserved = Math.max(0, Number(item.reservedStock || 0));
    const totals = lotTotals.get(item.id) || { valid: 0, expired: 0 };
    const usable = item.isPreparedItem || item.requiresValidityLabel
      ? Math.min(current, totals.valid)
      : current - totals.expired;
    return [item.id, Math.max(0, roundQty(usable - reserved))];
  }));

  return new Map(plans.filter(({ requirements }) => requirements.length).map(({ id, requirements }) => [
    id,
    Math.min(...requirements.map(({ inventoryItemId, stockQty }) =>
      Math.floor(((availableById.get(inventoryItemId) || 0) + 1e-9) / stockQty)))
  ]));
}

async function inspectLotsForItemTx(tx, { unitId, inventoryItemId, now }) {
  const activeLots = await tx.inventoryLot.findMany({
    where: {
      unitId,
      inventoryItemId,
      status: 'ACTIVE',
      remainingQty: { gt: 0 }
    },
    orderBy: [
      { expiresAt: 'asc' },
      { manufacturedAt: 'asc' },
      { id: 'asc' }
    ]
  });

  const nowMs = now.getTime();
  const validLots = [];
  let validLotQty = 0;
  let expiredLotQty = 0;

  for (const lot of activeLots) {
    const rem = roundQty(parseFloat(lot.remainingQty || 0));
    if (rem <= 0) continue;
    if (new Date(lot.expiresAt).getTime() <= nowMs) {
      expiredLotQty = roundQty(expiredLotQty + rem);
    } else {
      validLots.push({ ...lot, remainingNum: rem });
      validLotQty = roundQty(validLotQty + rem);
    }
  }

  return {
    activeLotsCount: activeLots.length,
    validLots,
    validLotQty,
    expiredLotQty
  };
}

function assertLotCoverage({ item, neededQty, otherReservedQty, lotInfo }) {
  const requiresLot = Boolean(item.isPreparedItem || item.requiresValidityLabel);

  if (requiresLot) {
    const availableInValidLots = roundQty(lotInfo.validLotQty - otherReservedQty);
    if (availableInValidLots + EPSILON < neededQty) {
      throw {
        status: 409,
        message: `Saldo insuficiente em lotes válidos de "${item.name}" (lotes válidos disponíveis: ${Math.max(0, availableInValidLots)} ${item.measureUnit}, necessário: ${neededQty} ${item.measureUnit}).`
      };
    }
    return;
  }

  if (lotInfo.expiredLotQty > 0) {
    const currentStock = roundQty(parseFloat(item.currentStock || 0));
    const usableStock = roundQty(currentStock - lotInfo.expiredLotQty - otherReservedQty);
    if (usableStock + EPSILON < neededQty) {
      throw {
        status: 409,
        message: `Saldo válido insuficiente de "${item.name}": há ${lotInfo.expiredLotQty} ${item.measureUnit} em lote(s) vencido(s). Disponível válido: ${Math.max(0, usableStock)} ${item.measureUnit}.`
      };
    }
  }
}

async function consumeValidLotsFefoTx(tx, { item, neededQty, lotInfo }) {
  let remainingToConsume = roundQty(neededQty);
  const allocations = [];

  for (const lot of lotInfo.validLots) {
    if (remainingToConsume <= EPSILON) break;
    const take = roundQty(Math.min(lot.remainingNum, remainingToConsume));
    if (take <= 0) continue;

    const nextRem = roundQty(Math.max(0, lot.remainingNum - take));
    await tx.inventoryLot.update({
      where: { id: lot.id },
      data: {
        remainingQty: nextRem,
        ...(nextRem <= EPSILON ? { status: 'CONSUMED', remainingQty: 0 } : {})
      }
    });

    allocations.push({
      lotId: lot.id,
      lotCode: lot.lotCode,
      quantity: take
    });

    remainingToConsume = roundQty(remainingToConsume - take);
  }

  const requiresLot = Boolean(item.isPreparedItem || item.requiresValidityLabel);
  if (requiresLot && remainingToConsume > EPSILON) {
    throw {
      status: 409,
      message: `Lotes válidos insuficientes para concluir baixa de "${item.name}" (faltam ${remainingToConsume} ${item.measureUnit}).`
    };
  }

  if (remainingToConsume > EPSILON) {
    allocations.push({
      lotId: null,
      lotCode: null,
      quantity: remainingToConsume
    });
  }

  return allocations;
}

function computeRequirementLineCost(item, req) {
  if (req.fromBaseUnit && req.baseQty > 0) {
    const baseCost = getItemCostPerBaseUnit(item);
    if (baseCost !== null && baseCost > 0) {
      return roundMoney(req.baseQty * baseCost);
    }
  }
  const avg = parseFloat(item.averageCost || 0);
  return avg > 0 ? roundMoney(req.stockQty * avg) : 0;
}

export async function reserveOrderItemStockTx(tx, {
  unitId,
  orderItemId,
  product,
  soldQuantity,
  now = new Date()
}) {
  const plan = await resolveProductRequirementsTx(tx, { unitId, product, soldQuantity });
  if (plan.requirements.length === 0) {
    return {
      reservations: [],
      recipeVersionId: plan.recipeVersionId,
      costSource: plan.costSource
    };
  }

  const createdReservations = [];

  for (const req of plan.requirements) {
    const locked = await tx.inventoryItem.updateMany({
      where: {
        id: req.inventoryItemId,
        unitId,
        isActive: true,
        isDraft: false
      },
      data: {
        reservedStock: {
          increment: req.stockQty
        }
      }
    });

    if (locked.count !== 1) {
      const ref = await tx.inventoryItem.findFirst({
        where: { id: req.inventoryItemId, unitId },
        select: { name: true, isDraft: true, isActive: true }
      });
      throw {
        status: 409,
        message: ref?.isDraft
          ? `O insumo "${ref.name}" está em rascunho sem embalagem confirmada e não pode ser vendido.`
          : `O insumo "${ref?.name || 'vinculado'}" está inativo ou indisponível no estoque.`
      };
    }

    const item = await tx.inventoryItem.findUnique({
      where: { id: req.inventoryItemId }
    });

    const currentStock = roundQty(parseFloat(item.currentStock || 0));
    const reservedAfter = roundQty(parseFloat(item.reservedStock || 0));
    const otherReserved = roundQty(Math.max(0, reservedAfter - req.stockQty));
    const availableBefore = roundQty(currentStock - otherReserved);

    if (currentStock - reservedAfter < -EPSILON) {
      throw {
        status: 409,
        message: `Estoque insuficiente de "${item.name}" para "${product.name}" (disponível: ${Math.max(0, availableBefore)} ${item.measureUnit}, necessário: ${req.stockQty} ${item.measureUnit}).`
      };
    }

    const lotInfo = await inspectLotsForItemTx(tx, {
      unitId,
      inventoryItemId: item.id,
      now
    });

    assertLotCoverage({
      item,
      neededQty: req.stockQty,
      otherReservedQty: otherReserved,
      lotInfo
    });

    const reservation = await tx.stockReservation.create({
      data: {
        unitId,
        orderItemId,
        inventoryItemId: item.id,
        quantity: req.stockQty,
        status: 'RESERVED'
      }
    });

    createdReservations.push(reservation);
  }

  if (plan.recipeVersionId || plan.costSource) {
    await tx.orderItem.update({
      where: { id: orderItemId },
      data: {
        recipeVersionIdSnapshot: plan.recipeVersionId,
        costSourceSnapshot: plan.costSource
      }
    });
  }

  return {
    reservations: createdReservations,
    recipeVersionId: plan.recipeVersionId,
    costSource: plan.costSource
  };
}

export async function confirmOrderItemStockTx(tx, {
  unitId,
  orderItemId,
  actorId,
  reason,
  product = null,
  soldQuantity = 1,
  now = new Date()
}) {
  const existingReservations = await tx.stockReservation.findMany({
    where: {
      orderItemId,
      unitId,
      status: 'RESERVED'
    },
    orderBy: { inventoryItemId: 'asc' }
  });

  let requirementsToDeduct = [];
  let recipeVersionIdSnapshot = null;
  let costSourceSnapshot = null;
  const fromExistingReservations = existingReservations.length > 0;

  if (fromExistingReservations) {
    const orderItemRec = await tx.orderItem.findUnique({
      where: { id: orderItemId },
      select: {
        quantity: true,
        recipeVersionIdSnapshot: true,
        costSourceSnapshot: true
      }
    });
    soldQuantity = orderItemRec?.quantity || soldQuantity;
    recipeVersionIdSnapshot = orderItemRec?.recipeVersionIdSnapshot || null;
    costSourceSnapshot = orderItemRec?.costSourceSnapshot || null;

    requirementsToDeduct = existingReservations.map((r) => ({
      reservationId: r.id,
      inventoryItemId: r.inventoryItemId,
      stockQty: roundQty(parseFloat(r.quantity || 0)),
      baseQty: null,
      fromBaseUnit: false
    }));
  } else if (product) {
    const plan = await resolveProductRequirementsTx(tx, { unitId, product, soldQuantity });
    recipeVersionIdSnapshot = plan.recipeVersionId;
    costSourceSnapshot = plan.costSource;
    requirementsToDeduct = plan.requirements.map((req) => ({
      reservationId: null,
      ...req
    }));
  }

  if (requirementsToDeduct.length === 0) {
    return {
      totalCost: null,
      unitCost: null,
      recipeVersionId: recipeVersionIdSnapshot,
      costSource: costSourceSnapshot
    };
  }

  let totalCostBrl = 0;

  for (const req of requirementsToDeduct) {
    const locked = await tx.inventoryItem.updateMany({
      where: {
        id: req.inventoryItemId,
        unitId,
        isActive: true,
        isDraft: false
      },
      data: {
        currentStock: {
          decrement: req.stockQty
        },
        ...(fromExistingReservations
          ? {
              reservedStock: {
                decrement: req.stockQty
              }
            }
          : {})
      }
    });

    if (locked.count !== 1) {
      const ref = await tx.inventoryItem.findFirst({
        where: { id: req.inventoryItemId, unitId },
        select: { name: true, isDraft: true }
      });
      throw {
        status: 409,
        message: ref?.isDraft
          ? `O insumo "${ref.name}" está em rascunho e não pode sofrer baixa.`
          : `O insumo "${ref?.name || 'vinculado'}" está inativo ou indisponível no estoque.`
      };
    }

    const item = await tx.inventoryItem.findUnique({
      where: { id: req.inventoryItemId }
    });

    const nextStock = roundQty(parseFloat(item.currentStock || 0));
    const nextReserved = roundQty(parseFloat(item.reservedStock || 0));

    if (nextReserved < 0) {
      await tx.inventoryItem.update({
        where: { id: item.id },
        data: { reservedStock: 0 }
      });
    }

    const safeReserved = Math.max(0, nextReserved);
    const availableBefore = roundQty(nextStock + req.stockQty - safeReserved);

    if (nextStock < -EPSILON || nextStock - safeReserved < -EPSILON) {
      throw {
        status: 409,
        message: `Estoque insuficiente de "${item.name}" para concluir a baixa (disponível: ${Math.max(0, availableBefore)} ${item.measureUnit}, necessário: ${req.stockQty} ${item.measureUnit}).`
      };
    }

    const lotInfo = await inspectLotsForItemTx(tx, {
      unitId,
      inventoryItemId: item.id,
      now
    });

    assertLotCoverage({
      item: { ...item, currentStock: roundQty(nextStock + req.stockQty) },
      neededQty: req.stockQty,
      otherReservedQty: safeReserved,
      lotInfo
    });

    const allocations = await consumeValidLotsFefoTx(tx, {
      item,
      neededQty: req.stockQty,
      lotInfo
    });

    const unitCost = roundQty(parseFloat(item.averageCost || 0));
    const lineCost = computeRequirementLineCost(item, req);
    totalCostBrl = roundMoney(totalCostBrl + lineCost);

    for (const alloc of allocations) {
      await tx.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          actorId,
          orderItemId,
          inventoryLotId: alloc.lotId,
          kind: 'CONSUMPTION',
          quantity: alloc.quantity,
          unitCost,
          reason,
          notes: alloc.lotCode ? `Lote FEFO ${alloc.lotCode}` : null,
          occurredAt: now
        }
      });
    }

    if (req.reservationId) {
      await tx.stockReservation.update({
        where: { id: req.reservationId },
        data: {
          status: 'CONFIRMED',
          resolvedAt: now
        }
      });
    } else {
      await tx.stockReservation.create({
        data: {
          unitId,
          orderItemId,
          inventoryItemId: item.id,
          quantity: req.stockQty,
          status: 'CONFIRMED',
          resolvedAt: now
        }
      });
    }
  }

  const unitCostSnapshot = soldQuantity > 0 ? roundQty(totalCostBrl / soldQuantity) : 0;

  await tx.orderItem.update({
    where: { id: orderItemId },
    data: {
      unitCostSnapshot,
      totalCostSnapshot: totalCostBrl,
      recipeVersionIdSnapshot,
      costSourceSnapshot: costSourceSnapshot || 'STOCK_COMPONENT'
    }
  });

  return {
    totalCost: totalCostBrl,
    unitCost: unitCostSnapshot,
    recipeVersionId: recipeVersionIdSnapshot,
    costSource: costSourceSnapshot
  };
}

export async function releaseOrderItemReservationsTx(tx, {
  unitId,
  orderItemId,
  now = new Date()
}) {
  const activeReservations = await tx.stockReservation.findMany({
    where: {
      unitId,
      orderItemId,
      status: 'RESERVED'
    },
    orderBy: { inventoryItemId: 'asc' }
  });

  for (const res of activeReservations) {
    const qty = roundQty(parseFloat(res.quantity || 0));
    if (qty > 0) {
      const item = await tx.inventoryItem.findUnique({
        where: { id: res.inventoryItemId },
        select: { id: true, reservedStock: true }
      });
      if (item) {
        const nextReserved = roundQty(Math.max(0, parseFloat(item.reservedStock || 0) - qty));
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: { reservedStock: nextReserved }
        });
      }
    }

    await tx.stockReservation.update({
      where: { id: res.id },
      data: {
        status: 'RELEASED',
        resolvedAt: now
      }
    });
  }

  return { releasedCount: activeReservations.length };
}

export async function discardOrderItemStockTx(tx, {
  unitId,
  orderItemId,
  actorId,
  reason = 'Cancelamento pós-preparo (descarte)',
  now = new Date()
}) {
  const cleanReason = String(reason || 'Cancelamento pós-preparo (descarte)').trim().slice(0, 255);

  const reservations = await tx.stockReservation.findMany({
    where: {
      unitId,
      orderItemId,
      status: { in: ['RESERVED', 'CONFIRMED'] }
    },
    orderBy: { inventoryItemId: 'asc' }
  });

  const stillReserved = reservations.filter((r) => r.status === 'RESERVED');

  if (stillReserved.length > 0) {
    for (const res of stillReserved) {
      const qty = roundQty(parseFloat(res.quantity || 0));
      if (qty <= 0) continue;

      await tx.inventoryItem.updateMany({
        where: { id: res.inventoryItemId, unitId },
        data: {
          currentStock: { decrement: qty },
          reservedStock: { decrement: qty }
        }
      });

      const item = await tx.inventoryItem.findUnique({ where: { id: res.inventoryItemId } });
      if (!item) continue;

      const nextStock = roundQty(parseFloat(item.currentStock || 0));
      const nextReserved = roundQty(parseFloat(item.reservedStock || 0));
      if (nextStock < 0 || nextReserved < 0) {
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            currentStock: Math.max(0, nextStock),
            reservedStock: Math.max(0, nextReserved)
          }
        });
      }

      const lotInfo = await inspectLotsForItemTx(tx, {
        unitId,
        inventoryItemId: item.id,
        now
      });
      const allocations = await consumeValidLotsFefoTx(tx, {
        item: { ...item, isPreparedItem: false, requiresValidityLabel: false },
        neededQty: qty,
        lotInfo
      });

      const unitCost = roundQty(parseFloat(item.averageCost || 0));
      for (const alloc of allocations) {
        await tx.stockMovement.create({
          data: {
            inventoryItemId: item.id,
            actorId,
            orderItemId,
            inventoryLotId: alloc.lotId,
            kind: 'LOSS',
            quantity: alloc.quantity,
            unitCost,
            reason: `Descarte pós-preparo · ${cleanReason}`,
            notes: alloc.lotCode ? `Lote ${alloc.lotCode}` : null,
            occurredAt: now
          }
        });
      }

      await tx.stockReservation.update({
        where: { id: res.id },
        data: {
          status: 'DISCARDED',
          resolvedAt: now
        }
      });
    }
    return { mode: 'DEDUCTED_AS_LOSS' };
  }

  const existingConsumptions = await tx.stockMovement.findMany({
    where: {
      orderItemId,
      kind: 'CONSUMPTION'
    }
  });

  for (const mov of existingConsumptions) {
    await tx.stockMovement.update({
      where: { id: mov.id },
      data: {
        kind: 'LOSS',
        reason: `Perda pós-preparo · ${mov.reason || ''}`.slice(0, 255),
        notes: [mov.notes, cleanReason].filter(Boolean).join(' · ').slice(0, 255)
      }
    });
  }

  await tx.stockReservation.updateMany({
    where: {
      unitId,
      orderItemId,
      status: 'CONFIRMED'
    },
    data: {
      status: 'DISCARDED',
      resolvedAt: now
    }
  });

  return {
    mode: 'CONVERTED_TO_LOSS',
    convertedMovements: existingConsumptions.length
  };
}

export async function consumeIngredientsForProductionTx(tx, {
  unitId,
  productionBatchId,
  actorId,
  recipeName,
  lotCode,
  outputLabel,
  components = [],
  multiplier = 1,
  now = new Date()
}) {
  const aggregated = new Map();

  for (const comp of components) {
    if (!comp.inventoryItemId || !comp.inventoryItem) continue;
    const neededBaseQty = roundQty(parseFloat(comp.quantity || 0) * multiplier);
    if (!(neededBaseQty > 0)) continue;

    const stockQty = baseQtyToStockQty(neededBaseQty, comp.inventoryItem);
    if (!(stockQty > 0)) continue;

    const prev = aggregated.get(comp.inventoryItemId);
    if (prev) {
      prev.stockQty = roundQty(prev.stockQty + stockQty);
      prev.baseQty = roundQty(prev.baseQty + neededBaseQty);
    } else {
      aggregated.set(comp.inventoryItemId, {
        inventoryItemId: comp.inventoryItemId,
        stockQty,
        baseQty: neededBaseQty,
        fromBaseUnit: true
      });
    }
  }

  const requirements = Array.from(aggregated.values()).sort(sortById);
  let totalBatchCost = 0;

  for (const req of requirements) {
    const locked = await tx.inventoryItem.updateMany({
      where: {
        id: req.inventoryItemId,
        unitId,
        isActive: true,
        isDraft: false
      },
      data: {
        currentStock: {
          decrement: req.stockQty
        }
      }
    });

    if (locked.count !== 1) {
      const ref = await tx.inventoryItem.findFirst({
        where: { id: req.inventoryItemId, unitId },
        select: { name: true, isDraft: true }
      });
      throw {
        status: 409,
        message: ref?.isDraft
          ? `O insumo "${ref.name}" está em rascunho sem embalagem confirmada e bloqueia a produção.`
          : `O insumo "${ref?.name || 'da ficha'}" está inativo ou indisponível no estoque.`
      };
    }

    const item = await tx.inventoryItem.findUnique({
      where: { id: req.inventoryItemId }
    });

    const nextStock = roundQty(parseFloat(item.currentStock || 0));
    const reservedStock = roundQty(Math.max(0, parseFloat(item.reservedStock || 0)));
    const availableBefore = roundQty(nextStock + req.stockQty - reservedStock);

    if (nextStock < -EPSILON || nextStock - reservedStock < -EPSILON) {
      throw {
        status: 409,
        message: `Saldo insuficiente de "${item.name}" para produzir "${recipeName}" (disponível: ${Math.max(0, availableBefore)} ${item.measureUnit}, necessário: ${req.stockQty} ${item.measureUnit}).`
      };
    }

    const lotInfo = await inspectLotsForItemTx(tx, {
      unitId,
      inventoryItemId: item.id,
      now
    });

    assertLotCoverage({
      item: { ...item, currentStock: roundQty(nextStock + req.stockQty) },
      neededQty: req.stockQty,
      otherReservedQty: reservedStock,
      lotInfo
    });

    const allocations = await consumeValidLotsFefoTx(tx, {
      item,
      neededQty: req.stockQty,
      lotInfo
    });

    const unitCost = roundQty(parseFloat(item.averageCost || 0));
    const lineCost = computeRequirementLineCost(item, req);
    totalBatchCost = roundMoney(totalBatchCost + lineCost);

    for (const alloc of allocations) {
      await tx.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          actorId,
          productionBatchId,
          inventoryLotId: alloc.lotId,
          kind: 'PRODUCTION_OUT',
          quantity: alloc.quantity,
          unitCost,
          reason: `Produção Lote ${lotCode}`,
          notes: `Matéria-prima para ${recipeName} (${outputLabel})${alloc.lotCode ? ` · Lote FEFO ${alloc.lotCode}` : ''}`,
          occurredAt: now
        }
      });
    }
  }

  return { totalBatchCost };
}
