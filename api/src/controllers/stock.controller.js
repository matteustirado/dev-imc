import prisma from '../config/db.js';
import { syncImageField, deleteMediaKey } from '../services/storage.service.js';

function roundQty(val) {
  return Math.round((Number(val) + Number.EPSILON) * 10000) / 10000;
}

function parsePositiveDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 10000000) return null;
  return roundQty(num);
}

function parseNonNegativeDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 10000000) return null;
  return roundQty(num);
}

function parseDateOnlyUtc(rawDate) {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const parsed = new Date(`${str}T12:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toSafeDisplayIso(dateVal) {
  if (!dateVal) return new Date().toISOString();
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}T12:00:00.000Z`;
}

async function resolveOrCreateSupplier(tx, unitId, rawName) {
  const cleanName = String(rawName || '').trim().slice(0, 120) || 'Fornecedor Geral';
  let supplier = await tx.supplier.findFirst({
    where: { unitId, name: cleanName }
  });
  if (!supplier) {
    supplier = await tx.supplier.create({
      data: { unitId, name: cleanName }
    });
  }
  return supplier;
}

export const getSuppliers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const suppliers = await prisma.supplier.findMany({
      where: { unitId },
      orderBy: { name: 'asc' }
    });
    return res.json(suppliers);
  } catch (error) {
    console.error('Erro ao buscar fornecedores:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar fornecedores.' });
  }
};

export const createSupplier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { name, taxId } = req.body;

    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'O nome do fornecedor é obrigatório.' });

    const supplier = await prisma.supplier.create({
      data: {
        unitId,
        name: cleanName,
        taxId: taxId ? String(taxId).trim() : null
      }
    });
    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Erro ao criar fornecedor:', error);
    return res.status(500).json({ error: 'Erro interno ao criar fornecedor.' });
  }
};

export const getInventoryItems = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const items = await prisma.inventoryItem.findMany({
      where: { unitId, isActive: true },
      include: { supplier: true },
      orderBy: { name: 'asc' }
    });
    return res.json(items);
  } catch (error) {
    console.error('Erro ao buscar itens de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar estoque.' });
  }
};

export const saveInventoryItem = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 120);
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome do item de estoque é obrigatório.' });
    }

    const unitsPerPack =
      data.unitsPerPack === '' || data.unitsPerPack === null || data.unitsPerPack === undefined
        ? 1
        : parsePositiveDecimal(data.unitsPerPack);
    const currentStock = parseNonNegativeDecimal(data.currentStock);
    const minStock = parseNonNegativeDecimal(data.minStock);
    const averageCost = parseNonNegativeDecimal(data.avgCost);

    if (unitsPerPack === null) {
      return res.status(400).json({ error: 'Informe uma quantidade por embalagem maior que zero.' });
    }
    if (currentStock === null || minStock === null || averageCost === null) {
      return res.status(400).json({ error: 'Saldo, estoque mínimo e custo médio não podem ser negativos.' });
    }

    let existingItem = null;
    if (data.id) {
      existingItem = await prisma.inventoryItem.findFirst({
        where: { id: String(data.id), unitId, isActive: true },
        select: {
          id: true,
          name: true,
          measureUnit: true,
          currentStock: true,
          averageCost: true,
          imageBase64: true
        }
      });
      if (!existingItem) {
        return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
      }
    }

    imageSync = await syncImageField({
      incoming: data.imageBase64,
      existing: existingItem?.imageBase64 || null,
      unitId,
      folder: 'stock'
    });

    const item = await prisma.$transaction(async (tx) => {
      let supplierId = null;
      if (data.supplier && String(data.supplier).trim() !== '') {
        const supplierRecord = await resolveOrCreateSupplier(tx, unitId, data.supplier);
        supplierId = supplierRecord.id;
      }

      const measureUnit = String(data.unit || existingItem?.measureUnit || 'UN').trim().slice(0, 20) || 'UN';

      const payload = {
        unitId,
        name: cleanName,
        category: data.category ? String(data.category).trim().slice(0, 60) : null,
        measureUnit,
        packName: data.packName ? String(data.packName).trim().slice(0, 40) : null,
        unitsPerPack,
        currentStock,
        minStock,
        averageCost,
        barcode: data.barcode ? String(data.barcode).trim().slice(0, 64) : null,
        imageBase64: imageSync.value,
        supplierId
      };

      if (existingItem) {
        const previousStock = roundQty(parseFloat(existingItem.currentStock || 0));
        const stockDiff = roundQty(currentStock - previousStock);

        const updated = await tx.inventoryItem.update({
          where: { id: existingItem.id },
          data: payload
        });

        if (stockDiff !== 0) {
          await tx.stockMovement.create({
            data: {
              inventoryItemId: updated.id,
              actorId,
              kind: 'ADJUSTMENT',
              quantity: Math.abs(stockDiff),
              unitCost: averageCost,
              reason: stockDiff > 0 ? 'Ajuste Manual na Edição (+)' : 'Ajuste Manual na Edição (-)',
              notes: `Saldo alterado de ${previousStock} para ${currentStock} ${measureUnit}`
            }
          });

          await tx.auditEvent.create({
            data: {
              unitId,
              actorId,
              action: 'STOCK_ITEM_STOCK_ADJUSTED',
              entityType: 'InventoryItem',
              entityId: updated.id,
              details: {
                itemName: cleanName,
                previousStock,
                nextStock: currentStock,
                difference: stockDiff,
                unit: measureUnit
              }
            }
          });
        }

        return updated;
      }

      const created = await tx.inventoryItem.create({
        data: payload
      });

      if (currentStock > 0) {
        await tx.stockMovement.create({
          data: {
            inventoryItemId: created.id,
            actorId,
            kind: 'ADJUSTMENT',
            quantity: currentStock,
            unitCost: averageCost,
            reason: 'Balanço Inicial de Cadastro'
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_ITEM_CREATED',
          entityType: 'InventoryItem',
          entityId: created.id,
          details: {
            itemName: cleanName,
            initialStock: currentStock,
            unit: measureUnit,
            averageCost
          }
        }
      });

      return created;
    });

    await deleteMediaKey(imageSync.oldKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(200).json({ success: true, item });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar item no estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar item no estoque.' });
  }
};

export const deactivateInventoryItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.inventoryItem.findFirst({
      where: { id, unitId, isActive: true },
      select: { id: true, name: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.inventoryItem.updateMany({
        where: { id, unitId },
        data: { isActive: false }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_ITEM_DEACTIVATED',
          entityType: 'InventoryItem',
          entityId: existing.id,
          details: { itemName: existing.name }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao deletar item:', error);
    return res.status(500).json({ error: 'Erro interno ao deletar item.' });
  }
};

export const adjustStockCounts = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { counts } = req.body || {};

    if (!counts || typeof counts !== 'object') {
      return res.status(400).json({ error: 'Informe os dados de contagem.' });
    }

    await prisma.$transaction(async (tx) => {
      for (const [itemId, countData] of Object.entries(counts)) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: itemId, unitId, isActive: true }
        });
        if (!item) continue;

        const packs = parseNonNegativeDecimal(countData?.packs);
        const units = parseNonNegativeDecimal(countData?.units);
        if (packs === null || units === null) {
          throw { status: 400, message: `Contagem inválida para "${item.name}". Não informe valores negativos.` };
        }

        const totalCounted = roundQty((packs * parseFloat(item.unitsPerPack)) + units);
        const previousStock = roundQty(parseFloat(item.currentStock));
        const difference = roundQty(totalCounted - previousStock);

        if (difference !== 0) {
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: { currentStock: totalCounted }
          });

          await tx.stockMovement.create({
            data: {
              inventoryItemId: item.id,
              actorId,
              kind: difference > 0 ? 'RECEIPT' : 'LOSS',
              quantity: Math.abs(difference),
              unitCost: parseFloat(item.averageCost || 0),
              reason: 'Ajuste de Balanço / Contagem Física',
              notes: `Contagem física: ${previousStock} -> ${totalCounted} ${item.measureUnit}`
            }
          });
        }
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar contagem:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar contagem física.' });
  }
};

export const registerStockLoss = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const data = req.body || {};

    const itemId = String(data.itemId || data.inventoryItemId || '').trim();
    const qty = parsePositiveDecimal(data.qty ?? data.quantity);
    const reason = String(data.reason || 'Quebra').trim().slice(0, 120) || 'Quebra';
    const notes = String(data.obs ?? data.notes ?? '').trim().slice(0, 500) || null;

    if (!itemId) {
      return res.status(400).json({ error: 'Selecione um item de estoque válido.' });
    }

    if (qty === null) {
      return res.status(400).json({ error: 'Informe uma quantidade válida maior que zero.' });
    }

    const outcome = await prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findFirst({
        where: { id: itemId, unitId, isActive: true }
      });

      if (!item) {
        throw { status: 404, message: 'Item de estoque não encontrado nesta unidade.' };
      }

      const previousStock = roundQty(parseFloat(item.currentStock || 0));
      if (qty > previousStock) {
        throw {
          status: 400,
          message: `Quantidade informada (${qty} ${item.measureUnit}) excede o saldo disponível em estoque (${previousStock} ${item.measureUnit}).`
        };
      }

      const deductResult = await tx.inventoryItem.updateMany({
        where: {
          id: item.id,
          unitId,
          isActive: true,
          currentStock: { gte: qty }
        },
        data: {
          currentStock: { decrement: qty }
        }
      });

      if (deductResult.count !== 1) {
        throw {
          status: 409,
          message: 'Saldo insuficiente ou alterado em outra operação simultânea. Atualize e tente novamente.'
        };
      }

      const updatedItem = await tx.inventoryItem.findUnique({
        where: { id: item.id }
      });

      const nextStock = roundQty(parseFloat(updatedItem?.currentStock ?? Math.max(0, previousStock - qty)));
      const unitCost = parseFloat(item.averageCost || 0);

      const movement = await tx.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          actorId,
          kind: 'LOSS',
          quantity: qty,
          unitCost,
          reason,
          notes
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_LOSS_REGISTERED',
          entityType: 'InventoryItem',
          entityId: item.id,
          details: {
            itemName: item.name,
            quantity: qty,
            unit: item.measureUnit,
            reason,
            notes,
            previousStock,
            nextStock
          }
        }
      });

      return { updatedItem, movement };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      item: outcome.updatedItem,
      movement: outcome.movement
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao registrar avaria de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar baixa por avaria.' });
  }
};

export const getPurchaseOrders = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const orders = await prisma.purchaseOrder.findMany({
      where: { unitId },
      include: {
        supplier: true,
        purchaseOrderItemRecords: {
          include: {
            inventoryItem: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = orders.map((po) => {
      const items = po.purchaseOrderItemRecords.map((item) => {
        const qty = parseFloat(item.quantity || 0);
        const unitCost = parseFloat(item.unitCost ?? item.inventoryItem?.averageCost ?? 0);
        const lineTotal = Number((qty * unitCost).toFixed(2));

        return {
          id: item.id,
          inventoryItemId: item.inventoryItemId,
          name: item.inventoryItem?.name || 'Item',
          qty,
          unit: item.inventoryItem?.measureUnit || 'UN',
          unitCost,
          cost: lineTotal.toFixed(2)
        };
      });

      const total = Number(items.reduce((sum, i) => sum + parseFloat(i.cost || 0), 0).toFixed(2));

      return {
        id: po.id,
        shortCode: `PO-${po.id.slice(0, 6).toUpperCase()}`,
        supplier: po.supplier?.name || 'Fornecedor Geral',
        date: po.expectedDate ? toSafeDisplayIso(po.expectedDate) : po.createdAt.toISOString(),
        expectedDate: po.expectedDate ? po.expectedDate.toISOString().split('T')[0] : '',
        createdAt: po.createdAt.toISOString(),
        status: po.status === 'RECEIVED' ? 'DELIVERED' : po.status,
        rawStatus: po.status,
        itemsCount: items.length,
        total,
        items
      };
    });

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao listar pedidos de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao listar pedidos de compra.' });
  }
};

export const createPurchaseOrder = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { supplier, expectedDate, items = [] } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um produto ao pedido de compra.' });
    }

    const expectedDateParsed = parseDateOnlyUtc(expectedDate);

    const created = await prisma.$transaction(async (tx) => {
      const unitInventory = await tx.inventoryItem.findMany({
        where: { unitId, isActive: true },
        include: { supplier: true }
      });

      const byId = new Map(unitInventory.map((i) => [i.id, i]));
      const byName = new Map(unitInventory.map((i) => [i.name.trim().toLowerCase(), i]));

      const resolvedLines = [];
      let inferredSupplierName = String(supplier || '').trim();

      for (const rawItem of items) {
        const qty = parsePositiveDecimal(rawItem?.orderQty ?? rawItem?.quantity ?? rawItem?.qty);
        if (qty === null) continue;

        const invId = String(rawItem?.inventoryItemId || '').trim();
        const rawName = String(rawItem?.name || '').trim().toLowerCase();
        const inv = (invId && byId.get(invId)) || (rawName && byName.get(rawName)) || null;

        if (!inv) {
          throw {
            status: 400,
            message: `Produto "${rawItem?.name || 'não identificado'}" não encontrado no estoque ativo.`
          };
        }

        if (!inferredSupplierName) {
          inferredSupplierName = String(rawItem?.supplier || inv.supplier?.name || '').trim();
        }

        resolvedLines.push({
          inventoryItemId: inv.id,
          quantity: qty,
          unitCost: parseFloat(inv.averageCost || 0)
        });
      }

      if (resolvedLines.length === 0) {
        throw { status: 400, message: 'Informe ao menos um produto válido com quantidade maior que zero.' };
      }

      const supplierRecord = await resolveOrCreateSupplier(tx, unitId, inferredSupplierName);

      const po = await tx.purchaseOrder.create({
        data: {
          unitId,
          supplierId: supplierRecord.id,
          expectedDate: expectedDateParsed,
          status: 'ORDERED',
          purchaseOrderItemRecords: {
            create: resolvedLines
          }
        },
        include: {
          supplier: true,
          purchaseOrderItemRecords: {
            include: { inventoryItem: true }
          }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_PURCHASE_CREATED',
          entityType: 'PurchaseOrder',
          entityId: po.id,
          details: {
            supplier: supplierRecord.name,
            itemsCount: resolvedLines.length
          }
        }
      });

      return po;
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({ success: true, purchaseOrder: created });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao criar pedido de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar pedido de compra.' });
  }
};

export const getStockReceipts = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const receipts = await prisma.stockReceipt.findMany({
      where: { unitId },
      include: {
        supplier: true,
        purchaseOrder: { select: { id: true } },
        stockReceiptItemRecords: {
          include: {
            inventoryItem: { select: { name: true, measureUnit: true } }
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
        purchaseId: rec.purchaseOrder ? `PO-${rec.purchaseOrder.id.slice(0, 6).toUpperCase()}` : null,
        date: toSafeDisplayIso(rec.issuedOn || rec.receivedAt),
        receivedAt: rec.receivedAt.toISOString(),
        itemsCount: rec.stockReceiptItemRecords.length,
        total: Number(total.toFixed(2))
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
    const {
      nfNumber,
      supplier,
      purchaseOrderId,
      date,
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
      const cleanPoId = String(purchaseOrderId || '').trim();
      if (cleanPoId) {
        linkedPo = await tx.purchaseOrder.findFirst({
          where: { id: cleanPoId, unitId },
          include: { supplier: true }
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
      }

      const supplierName = String(supplier || linkedPo?.supplier?.name || '').trim();
      const supplierRecord = await resolveOrCreateSupplier(tx, unitId, supplierName);

      const duplicateReceipt = await tx.stockReceipt.findFirst({
        where: {
          unitId,
          supplierId: supplierRecord.id,
          fiscalNumber: cleanNfNumber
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
        where: { unitId, isActive: true }
      });
      const byId = new Map(unitInventory.map((i) => [i.id, i]));
      const byName = new Map(unitInventory.map((i) => [i.name.trim().toLowerCase(), i]));

      const linesToProcess = [];
      let hasMissingOrPartial = false;

      for (const rawItem of items) {
        if (rawItem?.status === 'missing') {
          hasMissingOrPartial = true;
          continue;
        }

        const receivedQty = parsePositiveDecimal(rawItem?.receivedQty ?? rawItem?.quantity ?? rawItem?.qty);
        if (receivedQty === null) continue;

        const expectedQty = parseNonNegativeDecimal(rawItem?.expectedQty) ?? 0;
        if (rawItem?.status === 'different' || (expectedQty > 0 && receivedQty < expectedQty)) {
          hasMissingOrPartial = true;
        }

        const invId = String(rawItem?.inventoryItemId || '').trim();
        const rawName = String(rawItem?.name || '').trim().toLowerCase();
        const inv = (invId && byId.get(invId)) || (rawName && byName.get(rawName)) || null;

        if (!inv) {
          throw {
            status: 400,
            message: `Produto "${rawItem?.name || 'não identificado'}" não encontrado no estoque ativo.`
          };
        }

        const totalLineCost = parseNonNegativeDecimal(rawItem?.cost);
        if (totalLineCost === null) {
          throw { status: 400, message: `Custo inválido informado para "${inv.name}".` };
        }

        const unitCost = totalLineCost > 0
          ? roundQty(totalLineCost / receivedQty)
          : 0;

        linesToProcess.push({
          inv,
          receivedQty,
          unitCost,
          totalLineCost
        });
      }

      if (linesToProcess.length === 0) {
        throw { status: 400, message: 'Nenhum item com quantidade recebida maior que zero para injetar no estoque.' };
      }

      if (linkedPo) {
        const nextPoStatus = hasMissingOrPartial ? 'PARTIALLY_RECEIVED' : 'RECEIVED';
        const poUpdate = await tx.purchaseOrder.updateMany({
          where: {
            id: linkedPo.id,
            unitId,
            status: { in: ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'] }
          },
          data: { status: nextPoStatus }
        });

        if (poUpdate.count !== 1) {
          throw { status: 409, message: 'Este pedido de compra já foi atualizado em outra operação simultânea.' };
        }
      }

      const createdReceipt = await tx.stockReceipt.create({
        data: {
          unitId,
          supplierId: supplierRecord.id,
          purchaseOrderId: linkedPo?.id || null,
          fiscalNumber: cleanNfNumber,
          issuedOn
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
            inventoryItemId: line.inv.id,
            quantity: line.receivedQty,
            unitCost: line.unitCost
          }
        });

        await tx.inventoryItem.update({
          where: { id: line.inv.id },
          data: {
            currentStock: nextStock,
            averageCost: nextAvg
          }
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: line.inv.id,
            actorId,
            receiptItemId: receiptItem.id,
            kind: 'RECEIPT',
            quantity: line.receivedQty,
            unitCost: line.unitCost > 0 ? line.unitCost : prevAvg,
            reason: `Entrada NF-e ${cleanNfNumber}`
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_INVOICE_RECEIVED',
          entityType: 'StockReceipt',
          entityId: createdReceipt.id,
          details: {
            fiscalNumber: cleanNfNumber,
            supplier: supplierRecord.name,
            purchaseOrderId: linkedPo?.id || null,
            itemsCount: linesToProcess.length,
            totalValue: Number(totalReceiptValue.toFixed(2))
          }
        }
      });

      return createdReceipt;
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({ success: true, receipt });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao registrar entrada de NF-e:', error);
    return res.status(500).json({ error: 'Erro interno ao processar entrada de Nota Fiscal.' });
  }
};