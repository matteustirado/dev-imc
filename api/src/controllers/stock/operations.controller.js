import prisma from '../../config/db.js';
import {
  roundQty,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  isInventoryItemDraft
} from './stock.helpers.js';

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
          where: { id: itemId, unitId, isActive: true },
          include: { packRecords: { where: { isActive: true } } }
        });
        if (!item) continue;

        const packs = parseNonNegativeDecimal(countData?.packs);
        const units = parseNonNegativeDecimal(countData?.units);
        if (packs === null || units === null) {
          throw { status: 400, message: `Contagem inválida para "${item.name}". Não informe valores negativos.` };
        }

        const totalCounted = roundQty((packs * parseFloat(item.unitsPerPack)) + units);
        const previousStock = roundQty(parseFloat(item.currentStock));
        const reservedStock = roundQty(Math.max(0, parseFloat(item.reservedStock || 0)));
        const difference = roundQty(totalCounted - previousStock);

        if (difference !== 0) {
          if (isInventoryItemDraft(item)) {
            throw {
              status: 400,
              message: `O item "${item.name}" está salvo como rascunho sem conteúdo de embalagem confirmado. Corrija o cadastro antes de ajustar saldo.`
            };
          }

          if (totalCounted + 0.0001 < reservedStock) {
            throw {
              status: 409,
              message: `A contagem de "${item.name}" (${totalCounted} ${item.measureUnit}) está abaixo da quantidade reservada na fila do bar (${reservedStock} ${item.measureUnit}).`
            };
          }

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
        where: { id: itemId, unitId, isActive: true },
        include: { packRecords: { where: { isActive: true } } }
      });

      if (!item) {
        throw { status: 404, message: 'Item de estoque não encontrado nesta unidade.' };
      }

      if (isInventoryItemDraft(item)) {
        throw {
          status: 400,
          message: `O item "${item.name}" está salvo como rascunho sem conteúdo de embalagem confirmado. Corrija o cadastro antes de registrar baixa.`
        };
      }

      const previousStock = roundQty(parseFloat(item.currentStock || 0));
      const reservedStock = roundQty(Math.max(0, parseFloat(item.reservedStock || 0)));
      const freeStock = roundQty(Math.max(0, previousStock - reservedStock));

      if (qty > freeStock + 0.0001) {
        throw {
          status: 400,
          message: `Quantidade informada (${qty} ${item.measureUnit}) excede o saldo livre disponível (${freeStock} ${item.measureUnit}; reservado na fila: ${reservedStock} ${item.measureUnit}).`
        };
      }

      const deductResult = await tx.inventoryItem.updateMany({
        where: {
          id: item.id,
          unitId,
          isActive: true,
          currentStock: { gte: roundQty(qty + reservedStock) }
        },
        data: {
          currentStock: { decrement: qty }
        }
      });

      if (deductResult.count !== 1) {
        throw {
          status: 409,
          message: 'Saldo livre insuficiente ou alterado em outra operação simultânea. Atualize e tente novamente.'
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
