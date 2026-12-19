import prisma from '../../config/db.js';
import {
  deriveItemQuoteStatus,
  stockQtyToBaseQty
} from '../../services/procurementEngine.service.js';

export const MANAGER_ROLES = ['ADMIN', 'DEVELOPER'];
export const ALLOWED_BASE_UNITS = new Set(['ml', 'g', 'un']);
export const ALLOWED_CATALOG_STATUSES = new Set(['ACTIVE', 'REVIEW', 'INACTIVE', 'FUTURE', 'ALTERNATIVE']);
export const ALLOWED_PENDING_REASONS = new Set([
  'NO_QUOTE',
  'PRICE_TO_CONFIRM',
  'PACK_UNIT_TO_CONFIRM',
  'SUPPLIER_TO_CONFIRM',
  'PHOTO_PENDING'
]);

export function roundQty(val) {
  return Math.round((Number(val) + Number.EPSILON) * 10000) / 10000;
}

export function roundMoney(val) {
  return Number((Number(val) || 0).toFixed(2));
}

export function normalizeSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function parsePositiveDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 100000000) return null;
  return roundQty(num);
}

export function parseNonNegativeDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 100000000) return null;
  return roundQty(num);
}

export function parseOptionalPositiveInt(raw, max = 365) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) return null;
  return parsed;
}

export function parseOptionalShelfLifeDays(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1825) return null;
  return parsed;
}

export function parseDateOnlyUtc(rawDate) {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const parsed = new Date(`${str}T12:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toSafeDisplayIso(dateVal) {
  if (!dateVal) return new Date().toISOString();
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return new Date().toISOString();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}T12:00:00.000Z`;
}

export function inferBaseUnit(rawBaseUnit, rawMeasureUnit) {
  const cleanBase = String(rawBaseUnit || '').trim().toLowerCase();
  if (ALLOWED_BASE_UNITS.has(cleanBase)) return cleanBase;
  if (cleanBase === 'und' || cleanBase === 'unid') return 'un';

  const cleanMeasure = String(rawMeasureUnit || '').trim().toLowerCase();
  if (cleanMeasure === 'ml' || cleanMeasure === 'l' || cleanMeasure === 'litro' || cleanMeasure === 'litros') return 'ml';
  if (cleanMeasure === 'g' || cleanMeasure === 'kg' || cleanMeasure === 'gramas') return 'g';
  return 'un';
}

export function normalizeCatalogStatus(raw) {
  const upper = String(raw || 'ACTIVE').trim().toUpperCase();
  return ALLOWED_CATALOG_STATUSES.has(upper) ? upper : 'ACTIVE';
}

export function normalizePendingReason(raw) {
  const upper = String(raw || '').trim().toUpperCase();
  return ALLOWED_PENDING_REASONS.has(upper) ? upper : null;
}

export function formatPackRecord(pack) {
  const content =
    pack.packContent !== null && pack.packContent !== undefined
      ? roundQty(parseFloat(pack.packContent))
      : null;
  return {
    id: pack.id,
    inventoryItemId: pack.inventoryItemId,
    packName: pack.packName,
    packContent: content,
    barcode: pack.barcode || '',
    isDefault: Boolean(pack.isDefault),
    isActive: Boolean(pack.isActive),
    isConfirmed: content !== null && content > 0,
    notes: pack.notes || ''
  };
}

export function formatPackOption(pack) {
  const content =
    pack.packContent !== null && pack.packContent !== undefined
      ? roundQty(parseFloat(pack.packContent))
      : null;
  return {
    id: pack.id,
    packName: pack.packName,
    packContent: content,
    barcode: pack.barcode || '',
    isDefault: Boolean(pack.isDefault),
    isConfirmed: content !== null && content > 0
  };
}

export function isInventoryItemDraft(item) {
  if (item?.isDraft) return true;
  if (item?.packContent !== null && item?.packContent !== undefined && parseFloat(item.packContent) > 0) {
    return false;
  }
  const activePacks = (item?.packRecords || []).filter((p) => p.isActive !== false);
  const hasConfirmedPack = activePacks.some(
    (p) => p.packContent !== null && p.packContent !== undefined && parseFloat(p.packContent) > 0
  );
  return !hasConfirmedPack;
}

export async function resolveOrCreateSupplier(tx, unitId, rawName) {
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

export const INVENTORY_ITEM_FULL_INCLUDE = {
  supplier: true,
  packRecords: {
    where: { isActive: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
  },
  pendingRecords: {
    include: {
      createdBy: { select: { name: true } },
      resolvedBy: { select: { name: true } }
    },
    orderBy: [{ isResolved: 'asc' }, { createdAt: 'desc' }]
  },
  quoteOfferRecords: {
    where: { status: 'ACTIVE' },
    include: { supplier: { select: { name: true } } },
    orderBy: { createdAt: 'asc' }
  },
  _count: {
    select: {
      quoteOfferRecords: true,
      purchaseOrderItemRecords: true,
      stockReceiptItemRecords: true,
      recipeComponentRecords: true,
      productStockComponentRecords: true,
      inventoryLotRecords: true
    }
  }
};

export function formatInventoryItemPayload(item, referenceDate = new Date()) {
  const packs = (item.packRecords || []).map(formatPackRecord);
  const hasUnconfirmedPack = packs.some((p) => !p.isConfirmed);
  const isDraft = isInventoryItemDraft(item);
  const quoteSummary = deriveItemQuoteStatus(item, item.quoteOfferRecords || [], referenceDate);

  const pendings = (item.pendingRecords || []).map((p) => ({
    id: p.id,
    reason: p.reason,
    note: p.note || '',
    origin: p.origin || '',
    isResolved: Boolean(p.isResolved),
    resolvedAt: p.resolvedAt ? p.resolvedAt.toISOString() : null,
    resolvedByName: p.resolvedBy?.name || null,
    createdByName: p.createdBy?.name || 'Operador',
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString()
  }));

  const openManualReasons = new Set(pendings.filter((p) => !p.isResolved).map((p) => p.reason));
  const derivedReasons = [];

  if (quoteSummary.quoteStatus === 'NO_QUOTE') derivedReasons.push('NO_QUOTE');
  else if (quoteSummary.quoteStatus === 'PRICE_TO_CONFIRM') derivedReasons.push('PRICE_TO_CONFIRM');
  if (isDraft || hasUnconfirmedPack) derivedReasons.push('PACK_UNIT_TO_CONFIRM');

  const activeReasons = Array.from(new Set([...openManualReasons, ...derivedReasons]));

  return {
    id: item.id,
    unitId: item.unitId,
    supplierId: item.supplierId,
    supplier: item.supplier || null,
    sku: item.sku,
    name: item.name,
    brand: item.brand || '',
    variant: item.variant || '',
    category: item.category,
    family: item.family,
    measureUnit: item.measureUnit,
    baseUnit: item.baseUnit,
    packName: item.packName,
    unitsPerPack: item.unitsPerPack,
    packContent: item.packContent,
    packs,
    hasUnconfirmedPack,
    isDraft,
    currentStock: item.currentStock,
    minStock: item.minStock,
    averageCost: item.averageCost,
    barcode: item.barcode,
    imageBase64: item.imageBase64,
    catalogStatus: item.catalogStatus,
    originTag: item.originTag,
    notes: item.notes,
    isPreparedItem: item.isPreparedItem,
    requiresValidityLabel: item.requiresValidityLabel,
    openedShelfLifeDays: item.openedShelfLifeDays,
    storageCondition: item.storageCondition,
    alcoholAbv: item.alcoholAbv,
    isActive: item.isActive,
    quoteStatus: quoteSummary.quoteStatus,
    bestOfferSummary: quoteSummary.bestOffer,
    pendings,
    derivedPendingReasons: derivedReasons,
    activePendingReasons: activeReasons,
    hasPending: activeReasons.length > 0,
    linksCount: item._count || null
  };
}

export function formatPurchaseOrderRecord(po) {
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
      inventoryItemPackId: item.inventoryItemPackId || null,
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
      packContent: item.packContent
        ? parseFloat(item.packContent)
        : (item.inventoryItem?.packContent ? parseFloat(item.inventoryItem.packContent) : null),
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

export async function computePurchaseOrderStatusTx(tx, purchaseOrderId) {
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

export async function computeOpenOrderBaseByItem(unitId, txClient = prisma) {
  const openOrders = await txClient.purchaseOrder.findMany({
    where: {
      unitId,
      status: { in: ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'] }
    },
    include: {
      purchaseOrderItemRecords: {
        include: { inventoryItem: true }
      },
      stockReceiptRecords: {
        where: { status: 'CONFIRMED' },
        include: { stockReceiptItemRecords: true }
      }
    }
  });

  const openBaseMap = new Map();

  for (const po of openOrders) {
    const receivedByLineId = new Map();
    for (const rec of po.stockReceiptRecords || []) {
      for (const ri of rec.stockReceiptItemRecords || []) {
        if (ri.purchaseOrderItemId) {
          receivedByLineId.set(
            ri.purchaseOrderItemId,
            roundQty((receivedByLineId.get(ri.purchaseOrderItemId) || 0) + parseFloat(ri.quantity || 0))
          );
        }
      }
    }

    for (const line of po.purchaseOrderItemRecords || []) {
      const ordered = parseFloat(line.quantity || 0);
      const received = receivedByLineId.get(line.id) || 0;
      const pendingStockQty = Math.max(0, ordered - received);
      if (pendingStockQty <= 0) continue;

      const pendingBase = stockQtyToBaseQty(pendingStockQty, line.inventoryItem);
      openBaseMap.set(
        line.inventoryItemId,
        roundQty((openBaseMap.get(line.inventoryItemId) || 0) + pendingBase)
      );
    }
  }

  return openBaseMap;
}
