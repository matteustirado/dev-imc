import prisma from '../config/db.js';
import { syncImageField, deleteMediaKey } from '../services/storage.service.js';

const MANAGER_ROLES = ['ADMIN', 'DEVELOPER'];
const ALLOWED_BASE_UNITS = new Set(['ml', 'g', 'un']);
const ALLOWED_CATALOG_STATUSES = new Set(['ACTIVE', 'REVIEW', 'INACTIVE', 'FUTURE', 'ALTERNATIVE']);

function roundQty(val) {
  return Math.round((Number(val) + Number.EPSILON) * 10000) / 10000;
}

function roundMoney(val) {
  return Number((Number(val) || 0).toFixed(2));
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

function parseOptionalPositiveInt(raw, max = 365) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) return null;
  return parsed;
}

function parseOptionalShelfLifeDays(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1825) return null;
  return parsed;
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

function inferBaseUnit(rawBaseUnit, rawMeasureUnit) {
  const cleanBase = String(rawBaseUnit || '').trim().toLowerCase();
  if (ALLOWED_BASE_UNITS.has(cleanBase)) return cleanBase;
  if (cleanBase === 'und' || cleanBase === 'unid') return 'un';

  const cleanMeasure = String(rawMeasureUnit || '').trim().toLowerCase();
  if (cleanMeasure === 'ml' || cleanMeasure === 'l' || cleanMeasure === 'litro' || cleanMeasure === 'litros') return 'ml';
  if (cleanMeasure === 'g' || cleanMeasure === 'kg' || cleanMeasure === 'gramas') return 'g';
  return 'un';
}

function normalizeCatalogStatus(raw) {
  const upper = String(raw || 'ACTIVE').trim().toUpperCase();
  return ALLOWED_CATALOG_STATUSES.has(upper) ? upper : 'ACTIVE';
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

function formatPurchaseOrderRecord(po) {
  const confirmedReceipts = (po.stockReceiptRecords || []).filter((r) => r.status !== 'REVERSED');
  const receivedByLineId = new Map();
  const rejectedByLineId = new Map();
  const receivedByInvId = new Map();

  for (const receipt of confirmedReceipts) {
    for (const rItem of receipt.stockReceiptItemRecords || []) {
      const qty = roundQty(parseFloat(rItem.quantity || 0));
      const rej = roundQty(parseFloat(rItem.rejectedQuantity || 0));
      if (rItem.purchaseOrderItemId) {
        receivedByLineId.set(
          rItem.purchaseOrderItemId,
          roundQty((receivedByLineId.get(rItem.purchaseOrderItemId) || 0) + qty)
        );
        rejectedByLineId.set(
          rItem.purchaseOrderItemId,
          roundQty((rejectedByLineId.get(rItem.purchaseOrderItemId) || 0) + rej)
        );
      } else {
        receivedByInvId.set(
          rItem.inventoryItemId,
          roundQty((receivedByInvId.get(rItem.inventoryItemId) || 0) + qty)
        );
      }
    }
  }

  const items = (po.purchaseOrderItemRecords || []).map((item) => {
    const orderedQty = roundQty(parseFloat(item.quantity || 0));
    const unitCost = roundQty(parseFloat(item.unitCost ?? item.inventoryItem?.averageCost ?? 0));
    const contractedTotal = roundMoney(orderedQty * unitCost);

    let receivedQty = receivedByLineId.get(item.id) || 0;
    if (receivedQty === 0 && receivedByInvId.has(item.inventoryItemId)) {
      const legacyPool = receivedByInvId.get(item.inventoryItemId) || 0;
      const allocated = Math.min(orderedQty, legacyPool);
      receivedQty = roundQty(allocated);
      receivedByInvId.set(item.inventoryItemId, roundQty(legacyPool - allocated));
    }

    const rejectedQty = rejectedByLineId.get(item.id) || 0;
    const pendingQty = roundQty(Math.max(0, orderedQty - receivedQty));

    return {
      id: item.id,
      inventoryItemId: item.inventoryItemId,
      sku: item.inventoryItem?.sku || null,
      name: item.inventoryItem?.name || 'Item',
      qty: orderedQty,
      orderedQty,
      receivedQty,
      rejectedQty,
      pendingQty,
      unit: item.inventoryItem?.measureUnit || 'UN',
      baseUnit: item.inventoryItem?.baseUnit || 'un',
      packName: item.packName || item.inventoryItem?.packName || null,
      packContent: item.packContent ? parseFloat(item.packContent) : parseFloat(item.inventoryItem?.packContent || 1),
      orderedPacks: item.orderedPacks ? parseFloat(item.orderedPacks) : null,
      packPrice: item.packPrice ? parseFloat(item.packPrice) : null,
      unitCost,
      cost: contractedTotal.toFixed(2),
      contractedTotal,
      notes: item.notes || ''
    };
  });

  const itemsTotal = roundMoney(items.reduce((sum, i) => sum + i.contractedTotal, 0));
  const freightCost = roundMoney(parseFloat(po.freightCost || 0));
  const discountAmount = roundMoney(parseFloat(po.discountAmount || 0));
  const total = roundMoney(Math.max(0, itemsTotal + freightCost - discountAmount));
  const paidAmount = roundMoney(parseFloat(po.paidAmount || 0));

  const receivedValue = roundMoney(
    confirmedReceipts.reduce(
      (sum, rec) =>
        sum +
        (rec.stockReceiptItemRecords || []).reduce(
          (lineSum, ri) => lineSum + parseFloat(ri.quantity || 0) * parseFloat(ri.unitCost || 0),
          0
        ),
      0
    )
  );

  const now = new Date();
  const isOpen = ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status);
  const isOverdue = Boolean(isOpen && po.expectedDate && new Date(po.expectedDate) < now);

  return {
    id: po.id,
    shortCode: po.externalRef || `PO-${po.id.slice(0, 6).toUpperCase()}`,
    externalRef: po.externalRef || null,
    supplierId: po.supplierId,
    supplier: po.supplier?.name || 'Fornecedor Geral',
    supplierBranch: po.supplier?.branchName || null,
    date: po.expectedDate ? toSafeDisplayIso(po.expectedDate) : po.createdAt.toISOString(),
    expectedDate: po.expectedDate ? po.expectedDate.toISOString().split('T')[0] : '',
    createdAt: po.createdAt.toISOString(),
    status: po.status === 'RECEIVED' ? 'DELIVERED' : po.status,
    rawStatus: po.status,
    isOverdue,
    approvedByName: po.approvedBy?.name || null,
    approvedAt: po.approvedAt ? po.approvedAt.toISOString() : null,
    paymentStatus: po.paymentStatus || 'PENDING',
    paidAmount,
    paidAt: po.paidAt ? po.paidAt.toISOString() : null,
    freightCost,
    discountAmount,
    itemsTotal,
    total,
    receivedValue,
    pendingItemsCount: items.filter((i) => i.pendingQty > 0).length,
    receiptsCount: confirmedReceipts.length,
    notes: po.notes || '',
    itemsCount: items.length,
    items
  };
}

async function computePurchaseOrderStatusTx(tx, purchaseOrderId) {
  const po = await tx.purchaseOrder.findUnique({
    where: { id: purchaseOrderId },
    include: {
      purchaseOrderItemRecords: true,
      stockReceiptRecords: {
        where: { status: 'CONFIRMED' },
        include: { stockReceiptItemRecords: true }
      }
    }
  });

  if (!po) return null;
  if (po.status === 'CANCELLED') return 'CANCELLED';

  const formatted = formatPurchaseOrderRecord(po);
  if (formatted.items.length === 0) return po.status;

  const allFulfilled = formatted.items.every((line) => line.pendingQty <= 0.0001);
  const anyReceived = formatted.items.some((line) => line.receivedQty > 0.0001);

  if (allFulfilled) return 'RECEIVED';
  if (anyReceived) return 'PARTIALLY_RECEIVED';
  return po.status === 'DRAFT' ? 'DRAFT' : 'ORDERED';
}

function computeSalesSpikes(orderItems = [], now = new Date()) {
  const fourHoursMs = 4 * 60 * 60 * 1000;
  const recentCutoffMs = now.getTime() - fourHoursMs;
  const byProduct = new Map();

  for (const oi of orderItems) {
    const productId = oi.productId;
    if (!productId || !oi.product) continue;

    const qty = Number(oi.quantity || 0);
    if (qty <= 0) continue;

    const createdMs = new Date(oi.order.createdAt).getTime();
    let entry = byProduct.get(productId);
    if (!entry) {
      entry = {
        productId,
        productName: oi.product.name,
        category: oi.product.category?.name || 'Geral',
        recentQty: 0,
        baselineQty: 0,
        baselineBuckets: new Set(),
        stockComponents: (oi.product.productStockComponentRecords || []).map((c) => ({
          inventoryItemId: c.inventoryItemId,
          sku: c.inventoryItem?.sku || null,
          itemName: c.inventoryItem?.name || 'Insumo',
          unit: c.inventoryItem?.measureUnit || 'UN',
          qtyPerUnit: parseFloat(c.quantity || 0),
          currentStock: roundQty(parseFloat(c.inventoryItem?.currentStock || 0)),
          minStock: roundQty(parseFloat(c.inventoryItem?.minStock || 0))
        }))
      };
      byProduct.set(productId, entry);
    }

    if (createdMs >= recentCutoffMs) {
      entry.recentQty += qty;
    } else {
      entry.baselineQty += qty;
      entry.baselineBuckets.add(Math.floor(createdMs / fourHoursMs));
    }
  }

  const spikes = [];
  for (const entry of byProduct.values()) {
    if (entry.recentQty < 3) continue;

    const activeWindows = entry.baselineBuckets.size;
    const baselineAvg4h = activeWindows > 0 ? roundMoney(entry.baselineQty / activeWindows) : 0;
    const spikeRatio = baselineAvg4h > 0 ? roundMoney(entry.recentQty / baselineAvg4h) : null;
    const isSpike =
      (spikeRatio !== null && spikeRatio >= 1.8) ||
      (baselineAvg4h === 0 && entry.recentQty >= 5);

    if (!isSpike) continue;

    const primaryStock = entry.stockComponents[0] || null;
    const estimatedConsumed4h = primaryStock
      ? roundQty(entry.recentQty * primaryStock.qtyPerUnit)
      : null;

    spikes.push({
      productId: entry.productId,
      productName: entry.productName,
      category: entry.category,
      recentQty4h: entry.recentQty,
      baselineAvg4h,
      spikeRatio,
      primaryStockItemId: primaryStock?.inventoryItemId || null,
      primaryStockName: primaryStock?.itemName || null,
      primaryStockUnit: primaryStock?.unit || null,
      primaryCurrentStock: primaryStock ? primaryStock.currentStock : null,
      estimatedConsumed4h,
      stockComponentsCount: entry.stockComponents.length
    });
  }

  spikes.sort((a, b) => (b.spikeRatio || 99) - (a.spikeRatio || 99) || b.recentQty4h - a.recentQty4h);
  return spikes;
}

export const getProcurementOverview = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const now = new Date();
    const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

    const [inventory, orders, receipts, activeLots, recentOrderItems] = await Promise.all([
      prisma.inventoryItem.findMany({
        where: { unitId, isActive: true },
        include: { supplier: true },
        orderBy: { name: 'asc' }
      }),
      prisma.purchaseOrder.findMany({
        where: { unitId },
        include: {
          supplier: true,
          approvedBy: { select: { name: true } },
          purchaseOrderItemRecords: { include: { inventoryItem: true } },
          stockReceiptRecords: {
            include: { stockReceiptItemRecords: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.stockReceipt.findMany({
        where: { unitId, status: 'CONFIRMED' },
        include: { stockReceiptItemRecords: true }
      }),
      prisma.inventoryLot.findMany({
        where: { unitId, status: 'ACTIVE', expiresAt: { lte: in48h } },
        include: { inventoryItem: { select: { name: true, sku: true } } },
        orderBy: { expiresAt: 'asc' }
      }),
      prisma.orderItem.findMany({
        where: {
          voidedAt: null,
          order: {
            status: { not: 'CANCELLED' },
            createdAt: { gte: fourteenDaysAgo },
            shift: { unitId }
          }
        },
        include: {
          order: { select: { createdAt: true } },
          product: {
            include: {
              category: { select: { name: true } },
              productStockComponentRecords: {
                include: { inventoryItem: true }
              }
            }
          }
        }
      })
    ]);

    const formattedOrders = orders.map(formatPurchaseOrderRecord);
    const openOrders = formattedOrders.filter((o) => ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(o.rawStatus));
    const partialOrders = openOrders.filter((o) => o.rawStatus === 'PARTIALLY_RECEIVED');
    const overdueOrders = openOrders.filter((o) => o.isOverdue);
    const pendingApprovalOrders = openOrders.filter((o) => !o.approvedAt && o.rawStatus !== 'CANCELLED');
    const unpaidOrders = formattedOrders.filter(
      (o) => o.rawStatus !== 'CANCELLED' && o.paymentStatus !== 'PAID' && o.total > 0
    );

    const inTransitByItemId = new Map();
    for (const po of openOrders) {
      for (const line of po.items) {
        if (line.pendingQty > 0) {
          inTransitByItemId.set(
            line.inventoryItemId,
            roundQty((inTransitByItemId.get(line.inventoryItemId) || 0) + line.pendingQty)
          );
        }
      }
    }

    const belowMinItems = [];
    const reviewItems = [];
    let stockValue = 0;

    for (const item of inventory) {
      const current = roundQty(parseFloat(item.currentStock || 0));
      const min = roundQty(parseFloat(item.minStock || 0));
      const avg = parseFloat(item.averageCost || 0);
      const inTransit = inTransitByItemId.get(item.id) || 0;
      stockValue += current * avg;

      if (item.catalogStatus === 'REVIEW') {
        reviewItems.push({
          id: item.id,
          sku: item.sku || null,
          name: item.name,
          category: item.category || 'Geral',
          supplier: item.supplier?.name || null,
          unit: item.measureUnit,
          baseUnit: item.baseUnit
        });
      }

      if (item.catalogStatus === 'ACTIVE' && min > 0 && current <= min) {
        const netGap = roundQty(Math.max(0, min - current - inTransit));
        belowMinItems.push({
          id: item.id,
          sku: item.sku || null,
          name: item.name,
          category: item.category || 'Geral',
          supplier: item.supplier?.name || 'Sem fornecedor',
          unit: item.measureUnit,
          currentStock: current,
          minStock: min,
          inTransitQty: inTransit,
          netGap,
          avgCost: roundMoney(avg),
          coveredByOpenOrder: netGap <= 0
        });
      }
    }

    belowMinItems.sort((a, b) => Number(b.netGap > 0) - Number(a.netGap > 0) || b.netGap - a.netGap);

    const committedTotal = roundMoney(openOrders.reduce((sum, o) => sum + o.total, 0));
    const receivedTotal = roundMoney(
      receipts.reduce(
        (sum, rec) =>
          sum +
          rec.stockReceiptItemRecords.reduce(
            (s, ri) => s + parseFloat(ri.quantity || 0) * parseFloat(ri.unitCost || 0),
            0
          ),
        0
      )
    );
    const paidTotal = roundMoney(
      formattedOrders
        .filter((o) => o.rawStatus !== 'CANCELLED')
        .reduce((sum, o) => sum + o.paidAmount, 0)
    );

    const expiredLotsCount = activeLots.filter((l) => new Date(l.expiresAt) <= now).length;
    const expiringSoonLotsCount = activeLots.length - expiredLotsCount;
    const salesSpikes = computeSalesSpikes(recentOrderItems, now);

    return res.json({
      summary: {
        activeItemsCount: inventory.filter((i) => i.catalogStatus === 'ACTIVE').length,
        belowMinCount: belowMinItems.length,
        uncoveredCount: belowMinItems.filter((i) => !i.coveredByOpenOrder).length,
        reviewCount: reviewItems.length,
        openOrdersCount: openOrders.length,
        partialOrdersCount: partialOrders.length,
        overdueOrdersCount: overdueOrders.length,
        pendingApprovalCount: pendingApprovalOrders.length,
        unpaidOrdersCount: unpaidOrders.length,
        expiredLotsCount,
        expiringSoonLotsCount,
        salesSpikesCount: salesSpikes.length,
        stockValue: roundMoney(stockValue),
        committedTotal,
        receivedTotal,
        paidTotal
      },
      queues: {
        belowMinItems: belowMinItems.slice(0, 30),
        reviewItems: reviewItems.slice(0, 20),
        openOrders: openOrders.slice(0, 20),
        partialOrders: partialOrders.slice(0, 15),
        overdueOrders: overdueOrders.slice(0, 15),
        unpaidOrders: unpaidOrders.slice(0, 15),
        salesSpikes: salesSpikes.slice(0, 20),
        expiringLots: activeLots.slice(0, 20).map((l) => ({
          id: l.id,
          lotCode: l.lotCode,
          origin: l.origin,
          itemName: l.inventoryItem?.name || 'Item',
          remainingQty: roundQty(parseFloat(l.remainingQty || 0)),
          unitLabel: l.unitLabel || 'UN',
          storageCondition: l.storageCondition || '',
          expiresAt: l.expiresAt.toISOString(),
          isExpired: new Date(l.expiresAt) <= now
        }))
      }
    });
  } catch (error) {
    console.error('Erro ao montar central de compras:', error);
    return res.status(500).json({ error: 'Erro interno ao carregar a central de compras.' });
  }
};

export const getSuppliers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const suppliers = await prisma.supplier.findMany({
      where: { unitId, isActive: true },
      orderBy: { name: 'asc' }
    });
    return res.json(suppliers);
  } catch (error) {
    console.error('Erro ao buscar fornecedores:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar fornecedores.' });
  }
};

export const saveSupplier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 120);
    if (!cleanName) return res.status(400).json({ error: 'O nome do fornecedor é obrigatório.' });

    const minOrderValue =
      data.minOrderValue === '' || data.minOrderValue === null || data.minOrderValue === undefined
        ? null
        : parseNonNegativeDecimal(data.minOrderValue);

    const payload = {
      unitId,
      name: cleanName,
      branchName: data.branchName ? String(data.branchName).trim().slice(0, 120) : null,
      taxId: data.taxId ? String(data.taxId).trim().slice(0, 40) : null,
      contactName: data.contactName ? String(data.contactName).trim().slice(0, 120) : null,
      whatsapp: data.whatsapp ? String(data.whatsapp).trim().slice(0, 32) : null,
      email: data.email ? String(data.email).trim().slice(0, 180) : null,
      paymentTerms: data.paymentTerms ? String(data.paymentTerms).trim().slice(0, 120) : null,
      minOrderValue,
      leadTimeDays: parseOptionalPositiveInt(data.leadTimeDays),
      pickupAddress: data.pickupAddress ? String(data.pickupAddress).trim().slice(0, 255) : null,
      notes: data.notes ? String(data.notes).trim().slice(0, 1000) : null
    };

    if (data.id) {
      const existing = await prisma.supplier.findFirst({
        where: { id: String(data.id), unitId }
      });
      if (!existing) {
        return res.status(404).json({ error: 'Fornecedor não encontrado nesta unidade.' });
      }
      const updated = await prisma.supplier.update({
        where: { id: existing.id },
        data: payload
      });
      return res.json(updated);
    }

    const supplier = await prisma.supplier.create({ data: payload });
    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Erro ao salvar fornecedor:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar fornecedor.' });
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
    const effectiveRole = req.user.effectiveRole || req.user.role;
    const canAdjustBalance = MANAGER_ROLES.includes(effectiveRole);
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 120);
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome do item de estoque é obrigatório.' });
    }

    const unitsPerPack =
      data.unitsPerPack === '' || data.unitsPerPack === null || data.unitsPerPack === undefined
        ? 1
        : parsePositiveDecimal(data.unitsPerPack);
    const packContent =
      data.packContent === '' || data.packContent === null || data.packContent === undefined
        ? unitsPerPack
        : parsePositiveDecimal(data.packContent);
    const requestedStock = parseNonNegativeDecimal(data.currentStock);
    const minStock = parseNonNegativeDecimal(data.minStock);
    const averageCost = parseNonNegativeDecimal(data.avgCost);
    const alcoholAbv =
      data.alcoholAbv === '' || data.alcoholAbv === null || data.alcoholAbv === undefined
        ? null
        : parseNonNegativeDecimal(data.alcoholAbv);

    if (unitsPerPack === null || packContent === null) {
      return res.status(400).json({ error: 'Informe uma quantidade/conteúdo por embalagem maior que zero.' });
    }
    if (requestedStock === null || minStock === null || averageCost === null) {
      return res.status(400).json({ error: 'Saldo, estoque mínimo e custo médio não podem ser negativos.' });
    }
    if (alcoholAbv !== null && alcoholAbv > 100) {
      return res.status(400).json({ error: 'Teor alcoólico (ABV %) deve estar entre 0 e 100.' });
    }

    let existingItem = null;
    if (data.id) {
      existingItem = await prisma.inventoryItem.findFirst({
        where: { id: String(data.id), unitId, isActive: true },
        select: {
          id: true,
          name: true,
          measureUnit: true,
          baseUnit: true,
          currentStock: true,
          averageCost: true,
          imageBase64: true
        }
      });
      if (!existingItem) {
        return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
      }
    }

    const previousStock = existingItem ? roundQty(parseFloat(existingItem.currentStock || 0)) : 0;
    const currentStock = existingItem && !canAdjustBalance ? previousStock : (existingItem ? requestedStock : (canAdjustBalance ? requestedStock : 0));

    if (existingItem && !canAdjustBalance && roundQty(requestedStock - previousStock) !== 0) {
      return res.status(403).json({
        error: 'Apenas Gerência ou DEV podem ajustar saldo manualmente. Use recebimento de NF-e ou solicite contagem física.'
      });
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
      const baseUnit = inferBaseUnit(data.baseUnit || existingItem?.baseUnit, measureUnit);
      const isPreparedItem = Boolean(data.isPreparedItem);
      const openedShelfLifeDays = parseOptionalShelfLifeDays(data.openedShelfLifeDays);

      const payload = {
        unitId,
        sku: data.sku ? String(data.sku).trim().toUpperCase().slice(0, 40) : null,
        name: cleanName,
        category: data.category ? String(data.category).trim().slice(0, 60) : null,
        family: data.family ? String(data.family).trim().slice(0, 80) : null,
        measureUnit,
        baseUnit,
        packName: data.packName ? String(data.packName).trim().slice(0, 40) : null,
        unitsPerPack,
        packContent,
        currentStock,
        minStock,
        averageCost,
        barcode: data.barcode ? String(data.barcode).trim().slice(0, 64) : null,
        catalogStatus: normalizeCatalogStatus(data.catalogStatus),
        originTag: data.originTag ? String(data.originTag).trim().slice(0, 60) : null,
        notes: data.notes ? String(data.notes).trim().slice(0, 1000) : null,
        isPreparedItem,
        requiresValidityLabel: Boolean(data.requiresValidityLabel || isPreparedItem || openedShelfLifeDays),
        openedShelfLifeDays,
        storageCondition: data.storageCondition ? String(data.storageCondition).trim().slice(0, 80) : null,
        alcoholAbv,
        imageBase64: imageSync.value,
        supplierId
      };

      if (existingItem) {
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
            baseUnit,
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
        data: { isActive: false, catalogStatus: 'INACTIVE' }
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
              kind: 'ADJUSTMENT',
              quantity: Math.abs(difference),
              unitCost: parseFloat(item.averageCost || 0),
              reason: difference > 0 ? 'Ajuste de Balanço / Contagem (+)' : 'Ajuste de Balanço / Contagem (-)',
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

export const getStockMovements = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const itemId = String(req.query.itemId || '').trim();
    const limit = Math.min(200, Math.max(10, parseInt(req.query.limit, 10) || 80));

    const movements = await prisma.stockMovement.findMany({
      where: {
        inventoryItem: { unitId },
        ...(itemId ? { inventoryItemId: itemId } : {})
      },
      include: {
        inventoryItem: { select: { id: true, sku: true, name: true, measureUnit: true } },
        actor: { select: { name: true } }
      },
      orderBy: { occurredAt: 'desc' },
      take: limit
    });

    return res.json(
      movements.map((m) => ({
        id: m.id,
        inventoryItemId: m.inventoryItemId,
        sku: m.inventoryItem?.sku || null,
        itemName: m.inventoryItem?.name || 'Item',
        unit: m.inventoryItem?.measureUnit || 'UN',
        actorName: m.actor?.name || 'Sistema',
        kind: m.kind,
        quantity: roundQty(parseFloat(m.quantity || 0)),
        unitCost: m.unitCost !== null ? roundQty(parseFloat(m.unitCost)) : null,
        reason: m.reason || '',
        notes: m.notes || '',
        occurredAt: m.occurredAt.toISOString()
      }))
    );
  } catch (error) {
    console.error('Erro ao listar movimentações de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao listar trilha de movimentos.' });
  }
};

export const getPurchaseOrders = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const orders = await prisma.purchaseOrder.findMany({
      where: { unitId },
      include: {
        supplier: true,
        approvedBy: { select: { name: true } },
        purchaseOrderItemRecords: {
          include: { inventoryItem: true }
        },
        stockReceiptRecords: {
          include: { stockReceiptItemRecords: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json(orders.map(formatPurchaseOrderRecord));
  } catch (error) {
    console.error('Erro ao listar pedidos de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao listar pedidos de compra.' });
  }
};

export const createPurchaseOrder = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const effectiveRole = req.user.effectiveRole || req.user.role;
    const isManager = MANAGER_ROLES.includes(effectiveRole);

    const {
      supplier,
      expectedDate,
      externalRef,
      freightCost = 0,
      discountAmount = 0,
      notes,
      conditionsSnapshot,
      status: requestedStatus,
      items = []
    } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um produto ao pedido de compra.' });
    }

    const parsedFreight = parseNonNegativeDecimal(freightCost);
    const parsedDiscount = parseNonNegativeDecimal(discountAmount);
    if (parsedFreight === null || parsedDiscount === null) {
      return res.status(400).json({ error: 'Frete e desconto do pedido não podem ser negativos.' });
    }

    const expectedDateParsed = parseDateOnlyUtc(expectedDate);
    const initialStatus = requestedStatus === 'DRAFT' ? 'DRAFT' : 'ORDERED';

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

        const explicitUnitCost =
          rawItem?.unitCost !== undefined && rawItem?.unitCost !== '' && rawItem?.unitCost !== null
            ? parseNonNegativeDecimal(rawItem.unitCost)
            : null;
        const explicitLineTotal =
          rawItem?.cost !== undefined && rawItem?.cost !== '' && rawItem?.cost !== null
            ? parseNonNegativeDecimal(rawItem.cost)
            : null;
        const explicitPackPrice =
          rawItem?.packPrice !== undefined && rawItem?.packPrice !== '' && rawItem?.packPrice !== null
            ? parseNonNegativeDecimal(rawItem.packPrice)
            : null;
        const explicitPackContent =
          rawItem?.packContent !== undefined && rawItem?.packContent !== '' && rawItem?.packContent !== null
            ? parsePositiveDecimal(rawItem.packContent)
            : parseFloat(inv.packContent || inv.unitsPerPack || 1);
        const explicitOrderedPacks =
          rawItem?.orderedPacks !== undefined && rawItem?.orderedPacks !== '' && rawItem?.orderedPacks !== null
            ? parsePositiveDecimal(rawItem.orderedPacks)
            : null;

        let contractedUnitCost;
        if (explicitUnitCost !== null) {
          contractedUnitCost = explicitUnitCost;
        } else if (explicitLineTotal !== null && explicitLineTotal > 0) {
          contractedUnitCost = roundQty(explicitLineTotal / qty);
        } else if (explicitPackPrice !== null && explicitPackContent > 0) {
          contractedUnitCost = roundQty(explicitPackPrice / explicitPackContent);
        } else {
          contractedUnitCost = roundQty(parseFloat(inv.averageCost || 0));
        }

        resolvedLines.push({
          inventoryItemId: inv.id,
          quoteOfferId: rawItem?.quoteOfferId ? String(rawItem.quoteOfferId).trim() : null,
          quantity: qty,
          unitCost: contractedUnitCost,
          orderedPacks: explicitOrderedPacks,
          packName: rawItem?.packName ? String(rawItem.packName).trim().slice(0, 40) : inv.packName,
          packContent: explicitPackContent,
          packPrice: explicitPackPrice,
          notes: rawItem?.notes ? String(rawItem.notes).trim().slice(0, 255) : null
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
          externalRef: externalRef ? String(externalRef).trim().slice(0, 60) : null,
          expectedDate: expectedDateParsed,
          status: initialStatus,
          approvedById: isManager && initialStatus === 'ORDERED' ? actorId : null,
          approvedAt: isManager && initialStatus === 'ORDERED' ? new Date() : null,
          freightCost: parsedFreight,
          discountAmount: parsedDiscount,
          conditionsSnapshot: conditionsSnapshot && typeof conditionsSnapshot === 'object' ? conditionsSnapshot : null,
          notes: notes ? String(notes).trim().slice(0, 1000) : null,
          purchaseOrderItemRecords: {
            create: resolvedLines
          }
        },
        include: {
          supplier: true,
          approvedBy: { select: { name: true } },
          purchaseOrderItemRecords: { include: { inventoryItem: true } },
          stockReceiptRecords: { include: { stockReceiptItemRecords: true } }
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
            externalRef: po.externalRef,
            itemsCount: resolvedLines.length,
            freightCost: parsedFreight,
            discountAmount: parsedDiscount
          }
        }
      });

      return formatPurchaseOrderRecord(po);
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

export const approvePurchaseOrder = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id, unitId }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Pedido de compra não encontrado nesta unidade.' });
    }
    if (existing.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Pedido cancelado não pode ser aprovado.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: existing.status === 'DRAFT' ? 'ORDERED' : existing.status,
          approvedById: actorId,
          approvedAt: new Date()
        },
        include: {
          supplier: true,
          approvedBy: { select: { name: true } },
          purchaseOrderItemRecords: { include: { inventoryItem: true } },
          stockReceiptRecords: { include: { stockReceiptItemRecords: true } }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_PURCHASE_APPROVED',
          entityType: 'PurchaseOrder',
          entityId: po.id,
          details: { status: po.status }
        }
      });

      return formatPurchaseOrderRecord(po);
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true, purchaseOrder: updated });
  } catch (error) {
    console.error('Erro ao aprovar pedido de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao aprovar pedido de compra.' });
  }
};

export const recordPurchasePayment = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const { paidAmount, paymentStatus } = req.body || {};

    const parsedPaid = parseNonNegativeDecimal(paidAmount);
    if (parsedPaid === null) {
      return res.status(400).json({ error: 'Valor pago inválido.' });
    }

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id, unitId },
      include: {
        supplier: true,
        approvedBy: { select: { name: true } },
        purchaseOrderItemRecords: { include: { inventoryItem: true } },
        stockReceiptRecords: { include: { stockReceiptItemRecords: true } }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Pedido de compra não encontrado nesta unidade.' });
    }
    if (existing.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Não é possível registrar pagamento em pedido cancelado.' });
    }

    const formattedBefore = formatPurchaseOrderRecord(existing);
    const nextPaymentStatus = ['PENDING', 'PARTIAL', 'PAID'].includes(String(paymentStatus || '').toUpperCase())
      ? String(paymentStatus).toUpperCase()
      : parsedPaid <= 0
        ? 'PENDING'
        : parsedPaid + 0.01 >= formattedBefore.total
          ? 'PAID'
          : 'PARTIAL';

    const updated = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          paidAmount: roundMoney(parsedPaid),
          paymentStatus: nextPaymentStatus,
          paidAt: nextPaymentStatus === 'PENDING' ? null : new Date()
        },
        include: {
          supplier: true,
          approvedBy: { select: { name: true } },
          purchaseOrderItemRecords: { include: { inventoryItem: true } },
          stockReceiptRecords: { include: { stockReceiptItemRecords: true } }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_PURCHASE_PAYMENT_UPDATED',
          entityType: 'PurchaseOrder',
          entityId: po.id,
          details: {
            paidAmount: roundMoney(parsedPaid),
            paymentStatus: nextPaymentStatus,
            contractedTotal: formattedBefore.total
          }
        }
      });

      return formatPurchaseOrderRecord(po);
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true, purchaseOrder: updated });
  } catch (error) {
    console.error('Erro ao registrar pagamento do pedido:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar pagamento do pedido.' });
  }
};

export const cancelPurchaseOrder = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id, unitId },
      include: {
        stockReceiptRecords: { where: { status: 'CONFIRMED' }, select: { id: true } }
      }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Pedido de compra não encontrado nesta unidade.' });
    }
    if (existing.stockReceiptRecords.length > 0) {
      return res.status(409).json({
        error: 'Este pedido já possui recebimentos confirmados. Estorne os recebimentos antes de cancelar.'
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.purchaseOrder.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED' }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_PURCHASE_CANCELLED',
          entityType: 'PurchaseOrder',
          entityId: existing.id
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao cancelar pedido de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao cancelar pedido de compra.' });
  }
};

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
          name: ri.inventoryItem?.name || 'Item',
          unit: ri.inventoryItem?.measureUnit || 'UN',
          quantity: roundQty(parseFloat(ri.quantity || 0)),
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
        where: { unitId, isActive: true }
      });
      const byId = new Map(unitInventory.map((i) => [i.id, i]));
      const byName = new Map(unitInventory.map((i) => [i.name.trim().toLowerCase(), i]));

      const poLineById = new Map((formattedPoBefore?.items || []).map((l) => [l.id, l]));
      const poLineByInvId = new Map((formattedPoBefore?.items || []).map((l) => [l.inventoryItemId, l]));
      const incomingByPoLineId = new Map();

      const linesToProcess = [];

      for (const rawItem of items) {
        if (rawItem?.status === 'missing') continue;

        const receivedQty = parsePositiveDecimal(rawItem?.receivedQty ?? rawItem?.quantity ?? rawItem?.qty);
        if (receivedQty === null) continue;

        const rejectedQty = parseNonNegativeDecimal(rawItem?.rejectedQty ?? rawItem?.rejectedQuantity ?? 0) ?? 0;

        const invId = String(rawItem?.inventoryItemId || '').trim();
        const rawName = String(rawItem?.name || '').trim().toLowerCase();
        const inv = (invId && byId.get(invId)) || (rawName && byName.get(rawName)) || null;

        if (!inv) {
          throw {
            status: 400,
            message: `Produto "${rawItem?.name || 'não identificado'}" não encontrado no estoque ativo.`
          };
        }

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

        if (totalLineCost === null && explicitUnitCost === null) {
          const fallbackUnitCost = matchedPoLine?.unitCost ?? parseFloat(inv.averageCost || 0);
          linesToProcess.push({
            inv,
            purchaseOrderItemId: matchedPoLine?.id || null,
            receivedQty,
            rejectedQty,
            unitCost: roundQty(fallbackUnitCost),
            totalLineCost: roundMoney(fallbackUnitCost * receivedQty),
            divergenceReason: rawItem?.divergenceReason ? String(rawItem.divergenceReason).trim().slice(0, 255) : null,
            lotCode: rawItem?.lotCode ? String(rawItem.lotCode).trim().slice(0, 60) : null,
            expiresOn: parseDateOnlyUtc(rawItem?.expiresOn)
          });
          continue;
        }

        const unitCost =
          explicitUnitCost !== null
            ? explicitUnitCost
            : totalLineCost > 0
              ? roundQty(totalLineCost / receivedQty)
              : 0;

        linesToProcess.push({
          inv,
          purchaseOrderItemId: matchedPoLine?.id || null,
          receivedQty,
          rejectedQty,
          unitCost,
          totalLineCost: totalLineCost !== null ? roundMoney(totalLineCost) : roundMoney(unitCost * receivedQty),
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
            quantity: line.receivedQty,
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
              ? `Fornecedor: ${supplierRecord.name} · Pedido ${linkedPo.externalRef || linkedPo.id.slice(0, 6).toUpperCase()}`
              : `Fornecedor: ${supplierRecord.name}`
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
