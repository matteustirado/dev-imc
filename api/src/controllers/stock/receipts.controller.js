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
            if (projectedTotal > matchedPoLine.orderedQty + 0.0001) {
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
          if (prevStock > 0) {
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

        const conversionNote =
          line.selectedPack && line.receivedPacks
            ? ` · ${line.receivedPacks}× ${line.selectedPack.packName} (${parseFloat(line.selectedPack.packContent)} ${line.inv.baseUnit})`
            : '';

        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inv.id,
            actorId,
            receiptItemId: receiptItem.id,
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

    const outcome = await prisma.$transaction(async (tx) => {
      const receipt = await tx.stockReceipt.findFirst({
        where: { id, unitId },
        include: {
          supplier: true,
          stockReceiptItemRecords: {
            include: { inventoryItem: true }
          }
        }
      });

      if (!receipt) {
        throw { status: 404, message: 'Recebimento não encontrado nesta unidade.' };
      }
      if (receipt.status === 'REVERSED') {
        throw { status: 409, message: 'Este recebimento já foi estornado.' };
      }

      for (const line of receipt.stockReceiptItemRecords) {
        const qty = roundQty(parseFloat(line.quantity || 0));
        if (qty <= 0) continue;

        const currentStock = roundQty(parseFloat(line.inventoryItem?.currentStock || 0));
        if (currentStock + 0.0001 < qty) {
          throw {
            status: 409,
            message: `Não é possível estornar "${line.inventoryItem?.name || 'item'}": saldo atual (${currentStock}) menor que a quantidade recebida (${qty}).`
          };
        }

        const nextStock = roundQty(Math.max(0, currentStock - qty));

        await tx.inventoryItem.update({
          where: { id: line.inventoryItemId },
          data: { currentStock: nextStock }
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inventoryItemId,
            actorId,
            receiptItemId: line.id,
            kind: 'REVERSAL',
            quantity: qty,
            unitCost: parseFloat(line.unitCost || 0),
            reason: `Estorno NF-e ${receipt.fiscalNumber}`,
            notes: reason
          }
        });
      }

      await tx.stockReceipt.update({
        where: { id: receipt.id },
        data: {
          status: 'REVERSED',
          reversedAt: new Date(),
          reversedById: actorId,
          reversalReason: reason
        }
      });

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
            reason
          }
        }
      });

      return { nextPoStatus };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true, nextPoStatus: outcome.nextPoStatus });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao estornar recebimento:', error);
    return res.status(500).json({ error: 'Erro interno ao estornar recebimento.' });
  }
};
