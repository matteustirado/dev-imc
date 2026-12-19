import prisma from '../../config/db.js';
import {
  roundQty,
  roundMoney,
  isInventoryItemDraft,
  formatPurchaseOrderRecord
} from './stock.helpers.js';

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
        include: {
          supplier: true,
          packRecords: { where: { isActive: true } },
          pendingRecords: { where: { isResolved: false } }
        },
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
    let pendingItemsCount = 0;
    let draftItemsCount = 0;
    let stockValue = 0;

    for (const item of inventory) {
      const current = roundQty(parseFloat(item.currentStock || 0));
      const min = roundQty(parseFloat(item.minStock || 0));
      const avg = parseFloat(item.averageCost || 0);
      const inTransit = inTransitByItemId.get(item.id) || 0;
      const isDraft = isInventoryItemDraft(item);
      stockValue += current * avg;

      if (isDraft) draftItemsCount += 1;
      if (isDraft || (item.pendingRecords && item.pendingRecords.length > 0)) {
        pendingItemsCount += 1;
      }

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

      if (item.catalogStatus === 'ACTIVE' && !isDraft && min > 0 && current <= min) {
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
        pendingItemsCount,
        draftItemsCount,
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
