import prisma from '../../config/db.js';
import { baseQtyToStockQty } from '../../services/procurementEngine.service.js';
import {
  MANAGER_ROLES,
  roundQty,
  roundMoney,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  parseDateOnlyUtc,
  toSafeDisplayIso,
  isInventoryItemDraft,
  resolveOrCreateSupplier,
  formatPurchaseOrderRecord,
  computePurchaseOrderStatusTx
} from './stock.helpers.js';

const EPSILON = 0.0001;

function isNegativeAdjustmentReason(reason) {
  const clean = String(reason || '').toLowerCase();
  return (
    clean.includes('(-)') ||
    clean.includes('falta') ||
    clean.includes('redução') ||
    clean.includes('reducao') ||
    clean.includes('negativ') ||
    clean.includes('baixa')
  );
}

function getSignedDelta(mov) {
  const qty = roundQty(parseFloat(mov.quantity || 0));
  if (qty <= 0) return 0;
  if (mov.kind === 'RECEIPT' || mov.kind === 'PRODUCTION_IN') return qty;
  if (
    mov.kind === 'CONSUMPTION' ||
    mov.kind === 'PRODUCTION_OUT' ||
    mov.kind === 'LOSS' ||
    mov.kind === 'REVERSAL'
  ) {
    return -qty;
  }
  if (mov.kind === 'ADJUSTMENT') {
    return isNegativeAdjustmentReason(mov.reason) ? -qty : qty;
  }
  return 0;
}

function buildReceivedLotCode(nfNumber, date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const cleanNf = String(nfNumber || '').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || 'NF';
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `NF-${yy}${mm}${dd}-${cleanNf}-${rand}`.slice(0, 60);
}

async function computeUntrackedFifoRemainingByReceiptItemTx(tx, {
  inventoryItemId,
  currentStockBefore,
  allTrackedActiveLotsQty
}) {
  const movements = await tx.stockMovement.findMany({
    where: { inventoryItemId },
    include: {
      inventoryLot: {
        select: { id: true, origin: true }
      }
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }]
  });

  const untrackedMovs = movements.filter(
    (m) => !(m.inventoryLot && (m.inventoryLot.origin === 'RECEIVED' || m.inventoryLot.origin === 'PRODUCED'))
  );

  let ledgerUntrackedNet = 0;
  for (const mov of untrackedMovs) {
    ledgerUntrackedNet = roundQty(ledgerUntrackedNet + getSignedDelta(mov));
  }

  const currentUntrackedStock = roundQty(currentStockBefore - allTrackedActiveLotsQty);
  if (currentUntrackedStock < -0.01) {
    return {
      traceable: false,
      reason: 'Saldo físico inferior à soma dos lotes rastreados ativos; estorno sem lote bloqueado por segurança.'
    };
  }

  const legacyOpeningUntracked = roundQty(currentUntrackedStock - ledgerUntrackedNet);
  if (legacyOpeningUntracked < -0.01) {
    return {
      traceable: false,
      reason: 'Divergência entre o saldo sem lote e a trilha de movimentos impede identificar a origem da entrada.'
    };
  }

  const layers = [];
  if (legacyOpeningUntracked > EPSILON) {
    layers.push({ receiptItemId: null, qtyRemaining: legacyOpeningUntracked });
  }

  const seenReceiptItemIds = new Set();
  let hadUnmatchedOutbound = false;

  const consumeFifo = (qtyToConsume) => {
    let rem = roundQty(qtyToConsume);
    for (const layer of layers) {
      if (rem <= EPSILON) break;
      if (layer.qtyRemaining <= EPSILON) continue;
      const take = roundQty(Math.min(layer.qtyRemaining, rem));
      layer.qtyRemaining = roundQty(Math.max(0, layer.qtyRemaining - take));
      rem = roundQty(rem - take);
    }
    if (rem > 0.01) {
      hadUnmatchedOutbound = true;
    }
  };

  for (const mov of untrackedMovs) {
    const qty = roundQty(parseFloat(mov.quantity || 0));
    if (qty <= 0) continue;

    if (mov.kind === 'RECEIPT') {
      if (mov.receiptItemId) seenReceiptItemIds.add(mov.receiptItemId);
      layers.push({ receiptItemId: mov.receiptItemId || null, qtyRemaining: qty });
    } else if (mov.kind === 'PRODUCTION_IN') {
      layers.push({ receiptItemId: null, qtyRemaining: qty });
    } else if (mov.kind === 'ADJUSTMENT') {
      if (isNegativeAdjustmentReason(mov.reason)) {
        consumeFifo(qty);
      } else {
        layers.push({ receiptItemId: null, qtyRemaining: qty });
      }
    } else if (mov.kind === 'REVERSAL') {
      if (mov.receiptItemId) {
        let rem = qty;
        for (const layer of layers) {
          if (rem <= EPSILON) break;
          if (layer.receiptItemId !== mov.receiptItemId || layer.qtyRemaining <= EPSILON) continue;
          const take = roundQty(Math.min(layer.qtyRemaining, rem));
          layer.qtyRemaining = roundQty(Math.max(0, layer.qtyRemaining - take));
          rem = roundQty(rem - take);
        }
        if (rem > EPSILON) consumeFifo(rem);
      } else {
        consumeFifo(qty);
      }
    } else if (
      mov.kind === 'CONSUMPTION' ||
      mov.kind === 'PRODUCTION_OUT' ||
      mov.kind === 'LOSS'
    ) {
      consumeFifo(qty);
    }
  }

  const remainingSum = roundQty(layers.reduce((sum, l) => sum + l.qtyRemaining, 0));
  if (hadUnmatchedOutbound || Math.abs(remainingSum - Math.max(0, currentUntrackedStock)) > 0.01) {
    return {
      traceable: false,
      reason: 'Não foi possível reconciliar a origem exata do saldo sem lote para estorno físico seguro.'
    };
  }

  const remainingByReceiptItemId = new Map();
  for (const layer of layers) {
    if (!layer.receiptItemId || layer.qtyRemaining <= EPSILON) continue;
    remainingByReceiptItemId.set(
      layer.receiptItemId,
      roundQty((remainingByReceiptItemId.get(layer.receiptItemId) || 0) + layer.qtyRemaining)
    );
  }

  return {
    traceable: true,
    seenReceiptItemIds,
    remainingByReceiptItemId
  };
}

async function recomputeInventoryAverageCostTx(tx, {
  inventoryItemId,
  currentStockBefore,
  currentAvgBefore,
  reversedPhysicalValueTotal,
  nextStock,
  reversedReceiptId,
  reversedReceiptAt
}) {
  const movements = await tx.stockMovement.findMany({
    where: { inventoryItemId },
    include: {
      receiptItem: {
        select: {
          receiptId: true,
          receipt: {
            select: {
              id: true,
              status: true,
              receivedAt: true
            }
          }
        }
      }
    },
    orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }]
  });

  let actualNetOfAllMovements = 0;
  let runningQty = 0;
  let runningAvg = 0;
  let lastPositiveCost = 0;
  let hasNewerConfirmedReceipt = false;

  for (const mov of movements) {
    actualNetOfAllMovements = roundQty(actualNetOfAllMovements + getSignedDelta(mov));

    const movReceipt = mov.receiptItem?.receipt || null;
    const isFromReversedReceipt = Boolean(
      movReceipt &&
      (movReceipt.status === 'REVERSED' || movReceipt.id === reversedReceiptId)
    );

    if (isFromReversedReceipt) continue;

    if (
      mov.kind === 'RECEIPT' &&
      movReceipt &&
      movReceipt.status === 'CONFIRMED' &&
      movReceipt.receivedAt &&
      reversedReceiptAt &&
      new Date(movReceipt.receivedAt).getTime() > new Date(reversedReceiptAt).getTime()
    ) {
      hasNewerConfirmedReceipt = true;
    }

    const qty = roundQty(parseFloat(mov.quantity || 0));
    if (qty <= 0) continue;

    const unitCost =
      mov.unitCost !== null && mov.unitCost !== undefined
        ? roundQty(parseFloat(mov.unitCost))
        : 0;

    if (mov.kind === 'RECEIPT' || mov.kind === 'PRODUCTION_IN') {
      if (unitCost > 0) {
        lastPositiveCost = unitCost;
        if (runningQty > EPSILON && runningAvg > 0) {
          runningAvg = roundQty(((runningQty * runningAvg) + (qty * unitCost)) / (runningQty + qty));
        } else {
          runningAvg = unitCost;
        }
      }
      runningQty = roundQty(runningQty + qty);
    } else if (mov.kind === 'ADJUSTMENT') {
      if (isNegativeAdjustmentReason(mov.reason)) {
        runningQty = roundQty(Math.max(0, runningQty - qty));
      } else {
        if (unitCost > 0) {
          lastPositiveCost = unitCost;
          if (runningQty > EPSILON && runningAvg > 0) {
            runningAvg = roundQty(((runningQty * runningAvg) + (qty * unitCost)) / (runningQty + qty));
          } else {
            runningAvg = unitCost;
          }
        }
        runningQty = roundQty(runningQty + qty);
      }
    } else if (
      mov.kind === 'CONSUMPTION' ||
      mov.kind === 'PRODUCTION_OUT' ||
      mov.kind === 'LOSS' ||
      mov.kind === 'REVERSAL'
    ) {
      runningQty = roundQty(Math.max(0, runningQty - qty));
    }
  }

  const trueLegacyOpeningStock = roundQty(nextStock - actualNetOfAllMovements);

  if (Math.abs(trueLegacyOpeningStock) <= 0.01) {
    if (runningAvg > 0) return runningAvg;
    if (lastPositiveCost > 0) return lastPositiveCost;
    return 0;
  }

  if (trueLegacyOpeningStock > 0.01 && !hasNewerConfirmedReceipt && nextStock > EPSILON) {
    const remainingValue = (currentStockBefore * currentAvgBefore) - reversedPhysicalValueTotal;
    if (Number.isFinite(remainingValue) && remainingValue > 0) {
      return roundQty(remainingValue / nextStock);
    }
  }

  if (runningAvg > 0) return runningAvg;
  if (lastPositiveCost > 0) return lastPositiveCost;
  return nextStock > EPSILON ? roundQty(currentAvgBefore) : 0;
}

export const getStockReceipts = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const receipts = await prisma.stockReceipt.findMany({
      where: { unitId },
      include: {
        supplier: true,
        purchaseOrder: { select: { id: true, externalRef: true } },
        reversedBy: { select: { name: true } },
        stockReceiptItemRecords: {
          include: {
            inventoryItem: { select: { name: true, measureUnit: true, sku: true } }
          }
        }
      },
      orderBy: { receivedAt: 'desc' }
    });

    const formatted = receipts.map((rec) => {
      const total = rec.stockReceiptItemRecords.reduce(
        (sum, item) => sum + parseFloat(item.quantity || 0) * parseFloat(item.unitCost || 0),
        0
      );

      return {
        id: rec.id,
        nfNumber: rec.fiscalNumber,
        supplier: rec.supplier?.name || 'Fornecedor Geral',
        purchaseOrderId: rec.purchaseOrderId || null,
        purchaseId: rec.purchaseOrder
          ? rec.purchaseOrder.externalRef || `PO-${rec.purchaseOrder.id.slice(0, 6).toUpperCase()}`
          : null,
        status: rec.status || 'CONFIRMED',
        reversedAt: rec.reversedAt ? rec.reversedAt.toISOString() : null,
        reversedByName: rec.reversedBy?.name || null,
        reversalReason: rec.reversalReason || '',
        date: toSafeDisplayIso(rec.issuedOn || rec.receivedAt),
        receivedAt: rec.receivedAt.toISOString(),
        itemsCount: rec.stockReceiptItemRecords.length,
        total: roundMoney(total),
        items: rec.stockReceiptItemRecords.map((ri) => ({
          id: ri.id,
          purchaseOrderItemId: ri.purchaseOrderItemId || null,
          inventoryItemId: ri.inventoryItemId,
          inventoryItemPackId: ri.inventoryItemPackId || null,
          name: ri.inventoryItem?.name || 'Item',
          unit: ri.inventoryItem?.measureUnit || 'UN',
          quantity: roundQty(parseFloat(ri.quantity || 0)),
          receivedPacks: ri.receivedPacks !== null ? roundQty(parseFloat(ri.receivedPacks)) : null,
          packNameSnapshot: ri.packNameSnapshot || '',
          packContentSnapshot: ri.packContentSnapshot !== null ? roundQty(parseFloat(ri.packContentSnapshot)) : null,
          rejectedQuantity: roundQty(parseFloat(ri.rejectedQuantity || 0)),
          unitCost: roundQty(parseFloat(ri.unitCost || 0)),
          divergenceReason: ri.divergenceReason || '',
          lotCode: ri.lotCode || '',
          expiresOn: ri.expiresOn ? ri.expiresOn.toISOString().split('T')[0] : ''
        }))
      };
    });

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao listar notas fiscais de entrada:', error);
    return res.status(500).json({ error: 'Erro interno ao listar notas fiscais.' });
  }
};

export const createStockReceipt = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const effectiveRole = req.user.effectiveRole || req.user.role;
    const canApproveExcess = MANAGER_ROLES.includes(effectiveRole);

    const {
      nfNumber,
      supplier,
      purchaseOrderId,
      date,
      notes,
      allowExcess = false,
      items = []
    } = req.body || {};

    const cleanNfNumber = String(nfNumber || '').trim().replace(/\s+/g, ' ').slice(0, 100);
    if (!cleanNfNumber) {
      return res.status(400).json({ error: 'Informe o número da Nota Fiscal (NF-e).' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um produto recebido na Nota Fiscal.' });
    }

    const issuedOn = parseDateOnlyUtc(date) || new Date();
    const now = new Date();

    const receipt = await prisma.$transaction(async (tx) => {
      let linkedPo = null;
      let formattedPoBefore = null;
      const cleanPoId = String(purchaseOrderId || '').trim();

      if (cleanPoId) {
        linkedPo = await tx.purchaseOrder.findFirst({
          where: { id: cleanPoId, unitId },
          include: {
            supplier: true,
            approvedBy: { select: { name: true } },
            purchaseOrderItemRecords: { include: { inventoryItem: true } },
            stockReceiptRecords: {
              include: { stockReceiptItemRecords: true }
            }
          }
        });
        if (!linkedPo) {
          throw { status: 404, message: 'Pedido de compra vinculado não encontrado nesta unidade.' };
        }
        if (linkedPo.status === 'RECEIVED') {
          throw { status: 409, message: 'Este pedido de compra já foi totalmente recebido.' };
        }
        if (linkedPo.status === 'CANCELLED') {
          throw { status: 409, message: 'Este pedido de compra está cancelado e não aceita recebimento.' };
        }
        formattedPoBefore = formatPurchaseOrderRecord(linkedPo);
      }

      const supplierName = String(supplier || linkedPo?.supplier?.name || '').trim();
      const supplierRecord = await resolveOrCreateSupplier(tx, unitId, supplierName);

      const duplicateReceipt = await tx.stockReceipt.findFirst({
        where: {
          unitId,
          supplierId: supplierRecord.id,
          fiscalNumber: cleanNfNumber,
          status: 'CONFIRMED'
        },
        select: { id: true }
      });

      if (duplicateReceipt) {
        throw {
          status: 409,
          message: `A Nota Fiscal "${cleanNfNumber}" já foi registrada para o fornecedor "${supplierRecord.name}".`
        };
      }

      const unitInventory = await tx.inventoryItem.findMany({
        where: { unitId, isActive: true },
        include: { packRecords: { where: { isActive: true } } }
      });
      const byId = new Map(unitInventory.map((i) => [i.id, i]));
      const byName = new Map(unitInventory.map((i) => [i.name.trim().toLowerCase(), i]));

      const poLineById = new Map((formattedPoBefore?.items || []).map((l) => [l.id, l]));
      const poLineByInvId = new Map((formattedPoBefore?.items || []).map((l) => [l.inventoryItemId, l]));
      const incomingByPoLineId = new Map();

      const linesToProcess = [];

      for (const rawItem of items) {
        if (rawItem?.status === 'missing') continue;

        const invId = String(rawItem?.inventoryItemId || '').trim();
        const rawName = String(rawItem?.name || '').trim().toLowerCase();
        const inv = (invId && byId.get(invId)) || (rawName && byName.get(rawName)) || null;

        if (!inv) {
          throw {
            status: 400,
            message: `Produto "${rawItem?.name || 'não identificado'}" não encontrado no estoque ativo.`
          };
        }

        if (isInventoryItemDraft(inv)) {
          throw {
            status: 400,
            message: `O item "${inv.name}" está salvo como rascunho sem conteúdo de embalagem confirmado. Corrija o cadastro antes de registrar recebimento.`
          };
        }

        let selectedPack = null;
        let receivedPacks = null;
        let receivedQty = null;

        const rawPackId = String(rawItem?.inventoryItemPackId || '').trim();
        if (rawPackId) {
          selectedPack = (inv.packRecords || []).find((p) => p.id === rawPackId) || null;
          if (!selectedPack) {
            throw {
              status: 400,
              message: `Embalagem selecionada não pertence ao insumo "${inv.name}".`
            };
          }
          const packFactor =
            selectedPack.packContent !== null && selectedPack.packContent !== undefined
              ? parseFloat(selectedPack.packContent)
              : null;
          if (!(packFactor > 0)) {
            throw {
              status: 400,
              message: `A embalagem "${selectedPack.packName}" de "${inv.name}" está sem conteúdo confirmado e não pode ser usada para recebimento.`
            };
          }

          const parsedPacks = parsePositiveDecimal(rawItem?.receivedPacks);
          if (parsedPacks !== null) {
            receivedPacks = parsedPacks;
            const totalBaseQty = roundQty(parsedPacks * packFactor);
            receivedQty = baseQtyToStockQty(totalBaseQty, inv);
          }
        }

        if (receivedQty === null) {
          receivedQty = parsePositiveDecimal(rawItem?.receivedQty ?? rawItem?.quantity ?? rawItem?.qty);
        }
        if (receivedQty === null) continue;

        const rejectedQty = parseNonNegativeDecimal(rawItem?.rejectedQty ?? rawItem?.rejectedQuantity ?? 0) ?? 0;

        let matchedPoLine = null;
        if (linkedPo) {
          const explicitLineId = String(rawItem?.purchaseOrderItemId || rawItem?.poItemId || '').trim();
          matchedPoLine = (explicitLineId && poLineById.get(explicitLineId)) || poLineByInvId.get(inv.id) || null;

          if (matchedPoLine) {
            const alreadyIncoming = incomingByPoLineId.get(matchedPoLine.id) || 0;
            const nextIncoming = roundQty(alreadyIncoming + receivedQty);
            incomingByPoLineId.set(matchedPoLine.id, nextIncoming);

            const projectedTotal = roundQty(matchedPoLine.receivedQty + nextIncoming);
            if (projectedTotal > matchedPoLine.orderedQty + EPSILON) {
              if (!allowExcess || !canApproveExcess) {
                throw {
                  status: 400,
                  message: `Recebimento excede o saldo pendente de "${inv.name}" (pendente: ${matchedPoLine.pendingQty} ${inv.measureUnit}, informado: ${nextIncoming} ${inv.measureUnit}). Excesso requer aprovação explícita da Gerência.`
                };
              }
            }
          }
        }

        const totalLineCost =
          rawItem?.cost !== undefined && rawItem?.cost !== '' && rawItem?.cost !== null
            ? parseNonNegativeDecimal(rawItem.cost)
            : null;
        const explicitUnitCost =
          rawItem?.unitCost !== undefined && rawItem?.unitCost !== '' && rawItem?.unitCost !== null
            ? parseNonNegativeDecimal(rawItem.unitCost)
            : null;

        let unitCost;
        let resolvedLineCost;

        if (totalLineCost === null && explicitUnitCost === null) {
          unitCost = roundQty(matchedPoLine?.unitCost ?? parseFloat(inv.averageCost || 0));
          resolvedLineCost = roundMoney(unitCost * receivedQty);
        } else {
          unitCost =
            explicitUnitCost !== null
              ? explicitUnitCost
              : totalLineCost > 0
                ? roundQty(totalLineCost / receivedQty)
                : 0;
          resolvedLineCost = totalLineCost !== null ? roundMoney(totalLineCost) : roundMoney(unitCost * receivedQty);
        }

        linesToProcess.push({
          inv,
          selectedPack,
          receivedPacks,
          purchaseOrderItemId: matchedPoLine?.id || null,
          receivedQty,
          rejectedQty,
          unitCost,
          totalLineCost: resolvedLineCost,
          divergenceReason: rawItem?.divergenceReason ? String(rawItem.divergenceReason).trim().slice(0, 255) : null,
          lotCode: rawItem?.lotCode ? String(rawItem.lotCode).trim().slice(0, 60) : null,
          expiresOn: parseDateOnlyUtc(rawItem?.expiresOn)
        });
      }

      if (linesToProcess.length === 0) {
        throw { status: 400, message: 'Nenhum item com quantidade recebida maior que zero para injetar no estoque.' };
      }

      const createdReceipt = await tx.stockReceipt.create({
        data: {
          unitId,
          supplierId: supplierRecord.id,
          purchaseOrderId: linkedPo?.id || null,
          fiscalNumber: cleanNfNumber,
          issuedOn,
          status: 'CONFIRMED',
          notes: notes ? String(notes).trim().slice(0, 1000) : null
        }
      });

      const runningStockMap = new Map(
        unitInventory.map((i) => [
          i.id,
          {
            stock: parseFloat(i.currentStock || 0),
            avgCost: parseFloat(i.averageCost || 0)
          }
        ])
      );

      let totalReceiptValue = 0;

      for (const line of linesToProcess) {
        const state = runningStockMap.get(line.inv.id);
        const prevStock = state.stock;
        const prevAvg = state.avgCost;
        const nextStock = roundQty(prevStock + line.receivedQty);

        let nextAvg = prevAvg;
        if (line.unitCost > 0) {
          if (prevStock > EPSILON) {
            nextAvg = roundQty(((prevStock * prevAvg) + (line.receivedQty * line.unitCost)) / nextStock);
          } else {
            nextAvg = line.unitCost;
          }
        }

        state.stock = nextStock;
        state.avgCost = nextAvg;
        totalReceiptValue += line.totalLineCost;

        const receiptItem = await tx.stockReceiptItem.create({
          data: {
            receiptId: createdReceipt.id,
            purchaseOrderItemId: line.purchaseOrderItemId,
            inventoryItemId: line.inv.id,
            inventoryItemPackId: line.selectedPack?.id || null,
            quantity: line.receivedQty,
            receivedPacks: line.receivedPacks,
            packNameSnapshot: line.selectedPack?.packName || null,
            packContentSnapshot: line.selectedPack?.packContent || null,
            rejectedQuantity: line.rejectedQty,
            unitCost: line.unitCost,
            divergenceReason: line.divergenceReason,
            lotCode: line.lotCode,
            expiresOn: line.expiresOn
          }
        });

        await tx.inventoryItem.update({
          where: { id: line.inv.id },
          data: {
            currentStock: nextStock,
            averageCost: nextAvg
          }
        });

        let createdLotId = null;
        if (line.expiresOn || (line.inv.requiresValidityLabel && line.inv.openedShelfLifeDays)) {
          const expiresAt = line.expiresOn
            ? new Date(Date.UTC(
                line.expiresOn.getUTCFullYear(),
                line.expiresOn.getUTCMonth(),
                line.expiresOn.getUTCDate(),
                23,
                59,
                59
              ))
            : new Date(now.getTime() + Number(line.inv.openedShelfLifeDays) * 24 * 60 * 60 * 1000);

          const shelfLifeDays = Math.max(
            1,
            Math.round((expiresAt.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
          );

          const lotCode = line.lotCode || buildReceivedLotCode(cleanNfNumber, now);

          const receivedLot = await tx.inventoryLot.create({
            data: {
              unitId,
              inventoryItemId: line.inv.id,
              receiptItemId: receiptItem.id,
              lotCode,
              origin: 'RECEIVED',
              status: 'ACTIVE',
              initialQty: line.receivedQty,
              remainingQty: line.receivedQty,
              unitLabel: line.inv.measureUnit,
              manufacturedAt: now,
              expiresAt,
              shelfLifeDays,
              storageCondition: line.inv.storageCondition || 'Ambiente seco e fresco',
              notes: `Recebimento NF-e ${cleanNfNumber} (${supplierRecord.name})`,
              createdById: actorId
            }
          });
          createdLotId = receivedLot.id;
        }

        const conversionNote =
          line.selectedPack && line.receivedPacks
            ? ` · ${line.receivedPacks}× ${line.selectedPack.packName} (${parseFloat(line.selectedPack.packContent)} ${line.inv.baseUnit})`
            : '';

        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inv.id,
            actorId,
            receiptItemId: receiptItem.id,
            inventoryLotId: createdLotId,
            kind: 'RECEIPT',
            quantity: line.receivedQty,
            unitCost: line.unitCost,
            reason: `Entrada NF-e ${cleanNfNumber}`,
            notes: linkedPo
              ? `Fornecedor: ${supplierRecord.name} · Pedido ${linkedPo.externalRef || linkedPo.id.slice(0, 6).toUpperCase()}${conversionNote}`
              : `Fornecedor: ${supplierRecord.name}${conversionNote}`
          }
        });
      }

      let nextPoStatus = null;
      if (linkedPo) {
        nextPoStatus = await computePurchaseOrderStatusTx(tx, linkedPo.id);
        await tx.purchaseOrder.update({
          where: { id: linkedPo.id },
          data: { status: nextPoStatus }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_RECEIPT_CONFIRMED',
          entityType: 'StockReceipt',
          entityId: createdReceipt.id,
          details: {
            fiscalNumber: cleanNfNumber,
            supplier: supplierRecord.name,
            purchaseOrderId: linkedPo?.id || null,
            nextPoStatus,
            itemsCount: linesToProcess.length,
            totalValue: roundMoney(totalReceiptValue)
          }
        }
      });

      return { createdReceipt, nextPoStatus };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      receipt: receipt.createdReceipt,
      nextPoStatus: receipt.nextPoStatus
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao registrar recebimento de NF-e:', error);
    return res.status(500).json({ error: 'Erro interno ao processar entrada da Nota Fiscal.' });
  }
};

export const reverseStockReceipt = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const reason = String(req.body?.reason || 'Estorno de recebimento').trim().slice(0, 255);
    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const receipt = await tx.stockReceipt.findFirst({
        where: { id, unitId },
        include: {
          supplier: true,
          stockReceiptItemRecords: {
            include: {
              inventoryItem: true,
              inventoryLots: true
            }
          }
        }
      });

      if (!receipt) {
        throw { status: 404, message: 'Recebimento não encontrado nesta unidade.' };
      }
      if (receipt.status === 'REVERSED') {
        throw { status: 409, message: 'Este recebimento já foi estornado.' };
      }

      const involvedItemIds = [...new Set(receipt.stockReceiptItemRecords.map((l) => l.inventoryItemId))];

      const trackedLotsForItems = involvedItemIds.length > 0
        ? await tx.inventoryLot.findMany({
            where: {
              unitId,
              inventoryItemId: { in: involvedItemIds },
              status: 'ACTIVE',
              remainingQty: { gt: 0 },
              origin: { in: ['RECEIVED', 'PRODUCED'] }
            },
            select: {
              id: true,
              inventoryItemId: true,
              receiptItemId: true,
              remainingQty: true
            }
          })
        : [];

      const allTrackedLotsQtyByItem = new Map();
      for (const lot of trackedLotsForItems) {
        const rem = roundQty(parseFloat(lot.remainingQty || 0));
        if (rem <= 0) continue;
        allTrackedLotsQtyByItem.set(
          lot.inventoryItemId,
          roundQty((allTrackedLotsQtyByItem.get(lot.inventoryItemId) || 0) + rem)
        );
      }

      const aggregatedByItem = new Map();
      for (const line of receipt.stockReceiptItemRecords) {
        const qty = roundQty(parseFloat(line.quantity || 0));
        if (qty <= 0) continue;

        const unitCost = roundQty(parseFloat(line.unitCost || 0));
        const existing = aggregatedByItem.get(line.inventoryItemId);
        if (existing) {
          existing.totalQty = roundQty(existing.totalQty + qty);
          existing.totalValue = existing.totalValue + qty * unitCost;
          existing.lines.push(line);
        } else {
          aggregatedByItem.set(line.inventoryItemId, {
            inventoryItemId: line.inventoryItemId,
            itemName: line.inventoryItem?.name || 'item',
            measureUnit: line.inventoryItem?.measureUnit || 'UN',
            currentStockBefore: roundQty(parseFloat(line.inventoryItem?.currentStock || 0)),
            reservedStock: roundQty(Math.max(0, parseFloat(line.inventoryItem?.reservedStock || 0))),
            currentAvgBefore: roundQty(parseFloat(line.inventoryItem?.averageCost || 0)),
            allTrackedActiveLotsQty: allTrackedLotsQtyByItem.get(line.inventoryItemId) || 0,
            totalQty: qty,
            totalValue: qty * unitCost,
            lines: [line]
          });
        }
      }

      const reversalPlansByItem = new Map();

      for (const entry of aggregatedByItem.values()) {
        const freeStock = roundQty(Math.max(0, entry.currentStockBefore - entry.reservedStock));
        const hasUntrackedLines = entry.lines.some((l) => !Array.isArray(l.inventoryLots) || l.inventoryLots.length === 0);

        let untrackedFifo = null;
        if (hasUntrackedLines) {
          untrackedFifo = await computeUntrackedFifoRemainingByReceiptItemTx(tx, {
            inventoryItemId: entry.inventoryItemId,
            currentStockBefore: entry.currentStockBefore,
            allTrackedActiveLotsQty: entry.allTrackedActiveLotsQty
          });

          if (!untrackedFifo.traceable) {
            throw {
              status: 409,
              message: `Estorno físico bloqueado para "${entry.itemName}": ${untrackedFifo.reason}`
            };
          }
        }

        const linePlans = [];
        let desiredPhysicalTotal = 0;

        for (const line of entry.lines) {
          const lineQty = roundQty(parseFloat(line.quantity || 0));
          const lineUnitCost = roundQty(parseFloat(line.unitCost || 0));
          const linkedLots = Array.isArray(line.inventoryLots) ? line.inventoryLots : [];
          const hasOwnLots = linkedLots.length > 0;

          let lineDesiredPhysical = 0;
          if (hasOwnLots) {
            const ownActiveRemaining = roundQty(
              linkedLots.reduce(
                (sum, lot) => sum + (lot.status === 'ACTIVE' ? parseFloat(lot.remainingQty || 0) : 0),
                0
              )
            );
            lineDesiredPhysical = roundQty(Math.min(lineQty, ownActiveRemaining));
          } else {
            if (!untrackedFifo.seenReceiptItemIds.has(line.id)) {
              throw {
                status: 409,
                message: `Estorno físico bloqueado para "${entry.itemName}": a entrada da NF-e ${receipt.fiscalNumber} não possui movimento rastreável para comprovar a origem do saldo sem lote.`
              };
            }
            const traceableRemaining = untrackedFifo.remainingByReceiptItemId.get(line.id) || 0;
            lineDesiredPhysical = roundQty(Math.min(lineQty, traceableRemaining));
          }

          desiredPhysicalTotal = roundQty(desiredPhysicalTotal + lineDesiredPhysical);
          linePlans.push({
            line,
            lineQty,
            lineUnitCost,
            hasOwnLots,
            linkedLots,
            lineDesiredPhysical
          });
        }

        if (entry.reservedStock > EPSILON && desiredPhysicalTotal > freeStock + EPSILON) {
          throw {
            status: 409,
            message: `Não é possível estornar "${entry.itemName}" enquanto houver ${entry.reservedStock} ${entry.measureUnit} reservado(s) em pedidos na fila. Finalize ou cancele os pedidos pendentes primeiro.`
          };
        }

        let remainingFree = freeStock;
        let physicalReversedQty = 0;
        let physicalReversedValueTotal = 0;

        for (const plan of linePlans) {
          plan.linePhysicalRev = roundQty(Math.min(plan.lineDesiredPhysical, remainingFree));
          plan.lineAlreadyConsumed = roundQty(Math.max(0, plan.lineQty - plan.linePhysicalRev));
          remainingFree = roundQty(Math.max(0, remainingFree - plan.linePhysicalRev));
          physicalReversedQty = roundQty(physicalReversedQty + plan.linePhysicalRev);
          physicalReversedValueTotal += plan.linePhysicalRev * plan.lineUnitCost;
        }

        reversalPlansByItem.set(entry.inventoryItemId, {
          entry,
          linePlans,
          physicalReversedQty,
          physicalReversedValueTotal,
          alreadyConsumedQty: roundQty(Math.max(0, entry.totalQty - physicalReversedQty))
        });
      }

      await tx.stockReceipt.update({
        where: { id: receipt.id },
        data: {
          status: 'REVERSED',
          reversedAt: now,
          reversedById: actorId,
          reversalReason: reason
        }
      });

      const costRecomputations = [];
      let totalAlreadyConsumedLines = 0;

      for (const itemPlan of reversalPlansByItem.values()) {
        const { entry, linePlans, physicalReversedQty, physicalReversedValueTotal, alreadyConsumedQty } = itemPlan;
        const nextStock = roundQty(Math.max(entry.reservedStock, entry.currentStockBefore - physicalReversedQty));

        if (alreadyConsumedQty > EPSILON) {
          totalAlreadyConsumedLines += 1;
        }

        for (const plan of linePlans) {
          if (plan.linePhysicalRev <= EPSILON) continue;

          if (plan.hasOwnLots) {
            let lotReversedRemaining = plan.linePhysicalRev;
            for (const lot of plan.linkedLots) {
              if (lot.status !== 'ACTIVE' || lotReversedRemaining <= EPSILON) continue;
              const lotRem = roundQty(parseFloat(lot.remainingQty || 0));
              if (lotRem <= 0) continue;

              const deductLot = roundQty(Math.min(lotRem, lotReversedRemaining));
              const nextLotRem = roundQty(Math.max(0, lotRem - deductLot));

              await tx.inventoryLot.update({
                where: { id: lot.id },
                data: {
                  remainingQty: nextLotRem,
                  ...(nextLotRem <= EPSILON
                    ? {
                        status: 'DISCARDED',
                        remainingQty: 0,
                        discardedById: actorId,
                        discardedAt: now,
                        discardReason: `Estorno NF-e ${receipt.fiscalNumber}`
                      }
                    : {})
                }
              });

              await tx.stockMovement.create({
                data: {
                  inventoryItemId: plan.line.inventoryItemId,
                  actorId,
                  receiptItemId: plan.line.id,
                  inventoryLotId: lot.id,
                  kind: 'REVERSAL',
                  quantity: deductLot,
                  unitCost: plan.lineUnitCost,
                  reason: `Estorno NF-e ${receipt.fiscalNumber}`,
                  notes: plan.lineAlreadyConsumed > EPSILON
                    ? `${reason} · Lote ${lot.lotCode} · Parcial: ${plan.lineAlreadyConsumed} ${entry.measureUnit} já consumido(s) sem reescrever vendas passadas`
                    : `${reason} · Lote ${lot.lotCode}`,
                  occurredAt: now
                }
              });

              lotReversedRemaining = roundQty(Math.max(0, lotReversedRemaining - deductLot));
            }
          } else {
            await tx.stockMovement.create({
              data: {
                inventoryItemId: plan.line.inventoryItemId,
                actorId,
                receiptItemId: plan.line.id,
                kind: 'REVERSAL',
                quantity: plan.linePhysicalRev,
                unitCost: plan.lineUnitCost,
                reason: `Estorno NF-e ${receipt.fiscalNumber}`,
                notes: plan.lineAlreadyConsumed > EPSILON
                  ? `${reason} · Parcial (FIFO): ${plan.lineAlreadyConsumed} ${entry.measureUnit} já consumido(s) sem reescrever vendas passadas`
                  : reason,
                occurredAt: now
              }
            });
          }
        }

        const nextAvgCost = await recomputeInventoryAverageCostTx(tx, {
          inventoryItemId: entry.inventoryItemId,
          currentStockBefore: entry.currentStockBefore,
          currentAvgBefore: entry.currentAvgBefore,
          reversedPhysicalValueTotal: physicalReversedValueTotal,
          nextStock,
          reversedReceiptId: receipt.id,
          reversedReceiptAt: receipt.receivedAt
        });

        await tx.inventoryItem.update({
          where: { id: entry.inventoryItemId },
          data: {
            currentStock: nextStock,
            averageCost: nextAvgCost
          }
        });

        const avgReceiptUnitCost = entry.totalQty > 0 ? roundQty(entry.totalValue / entry.totalQty) : 0;
        const consumedCostImpactBrl = alreadyConsumedQty > EPSILON
          ? roundMoney(alreadyConsumedQty * (avgReceiptUnitCost - nextAvgCost))
          : 0;

        costRecomputations.push({
          inventoryItemId: entry.inventoryItemId,
          itemName: entry.itemName,
          receivedQty: entry.totalQty,
          physicalReversedQty,
          alreadyConsumedQty,
          previousStock: entry.currentStockBefore,
          nextStock,
          previousAverageCost: entry.currentAvgBefore,
          nextAverageCost: nextAvgCost,
          consumedCostImpactBrl
        });
      }

      if (totalAlreadyConsumedLines > 0) {
        await tx.stockReceipt.update({
          where: { id: receipt.id },
          data: {
            reversalReason: `${reason} (estorno restrito ao saldo remanescente da nota; parcela já consumida preservada)`.slice(0, 255)
          }
        });
      }

      let nextPoStatus = null;
      if (receipt.purchaseOrderId) {
        nextPoStatus = await computePurchaseOrderStatusTx(tx, receipt.purchaseOrderId);
        if (nextPoStatus) {
          await tx.purchaseOrder.update({
            where: { id: receipt.purchaseOrderId },
            data: { status: nextPoStatus }
          });
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_RECEIPT_REVERSED',
          entityType: 'StockReceipt',
          entityId: receipt.id,
          details: {
            fiscalNumber: receipt.fiscalNumber,
            supplier: receipt.supplier?.name || null,
            purchaseOrderId: receipt.purchaseOrderId,
            nextPoStatus,
            reason,
            hadAlreadyConsumedStock: totalAlreadyConsumedLines > 0,
            costRecomputations
          }
        }
      });

      return { nextPoStatus, costRecomputations, hadAlreadyConsumedStock: totalAlreadyConsumedLines > 0 };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({
      success: true,
      nextPoStatus: outcome.nextPoStatus,
      hadAlreadyConsumedStock: outcome.hadAlreadyConsumedStock,
      costRecomputations: outcome.costRecomputations
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao estornar recebimento:', error);
    return res.status(500).json({ error: 'Erro interno ao estornar recebimento.' });
  }
};
