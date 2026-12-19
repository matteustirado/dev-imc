import prisma from '../../config/db.js';
import {
  MANAGER_ROLES,
  roundQty,
  roundMoney,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  parseDateOnlyUtc,
  isInventoryItemDraft,
  resolveOrCreateSupplier,
  formatPurchaseOrderRecord
} from './stock.helpers.js';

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
        include: {
          supplier: true,
          packRecords: { where: { isActive: true } }
        }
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

        if (isInventoryItemDraft(inv)) {
          throw {
            status: 400,
            message: `O item "${inv.name}" está salvo como rascunho sem conteúdo de embalagem confirmado. Corrija o cadastro antes de gerar pedido.`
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
            : (inv.packContent ? parseFloat(inv.packContent) : null);
        const explicitOrderedPacks =
          rawItem?.orderedPacks !== undefined && rawItem?.orderedPacks !== '' && rawItem?.orderedPacks !== null
            ? parsePositiveDecimal(rawItem.orderedPacks)
            : null;

        let contractedUnitCost;
        if (explicitUnitCost !== null) {
          contractedUnitCost = explicitUnitCost;
        } else if (explicitLineTotal !== null && explicitLineTotal > 0) {
          contractedUnitCost = roundQty(explicitLineTotal / qty);
        } else if (explicitPackPrice !== null && explicitPackContent && explicitPackContent > 0) {
          contractedUnitCost = roundQty(explicitPackPrice / explicitPackContent);
        } else {
          contractedUnitCost = roundQty(parseFloat(inv.averageCost || 0));
        }

        resolvedLines.push({
          inventoryItemId: inv.id,
          inventoryItemPackId: rawItem?.inventoryItemPackId ? String(rawItem.inventoryItemPackId).trim() : null,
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
