import prisma from '../../config/db.js';
import {
  roundQty,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  parseDateOnlyUtc,
  formatPackOption
} from './stock.helpers.js';

export const getRequisitions = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const requisitions = await prisma.purchaseRequisition.findMany({
      where: { unitId },
      include: {
        createdBy: { select: { name: true } },
        items: {
          include: {
            inventoryItem: {
              select: {
                id: true,
                sku: true,
                name: true,
                brand: true,
                variant: true,
                category: true,
                measureUnit: true,
                baseUnit: true,
                packName: true,
                packContent: true,
                isDraft: true,
                catalogStatus: true,
                packRecords: {
                  where: { isActive: true },
                  orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
                }
              }
            }
          }
        },
        quoteRounds: {
          select: { id: true, title: true, status: true, createdAt: true }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json(
      requisitions.map((r) => ({
        id: r.id,
        shortCode: `REQ-${r.id.slice(0, 6).toUpperCase()}`,
        sector: r.sector,
        eventLabel: r.eventLabel || '',
        neededOn: r.neededOn ? r.neededOn.toISOString().split('T')[0] : '',
        source: r.source || '',
        priority: r.priority,
        status: r.status,
        notes: r.notes || '',
        createdByName: r.createdBy?.name || 'Sistema',
        createdAt: r.createdAt.toISOString(),
        itemsCount: r.items.length,
        quoteRounds: r.quoteRounds,
        items: r.items.map((i) => ({
          id: i.id,
          inventoryItemId: i.inventoryItemId,
          sku: i.inventoryItem?.sku || null,
          name: i.inventoryItem?.name || 'Item',
          brand: i.inventoryItem?.brand || '',
          variant: i.inventoryItem?.variant || '',
          category: i.inventoryItem?.category || 'Geral',
          baseUnit: i.inventoryItem?.baseUnit || 'un',
          packName: i.inventoryItem?.packName || 'Embalagem',
          packContent:
            i.inventoryItem?.packContent !== null && i.inventoryItem?.packContent !== undefined
              ? parseFloat(i.inventoryItem.packContent)
              : null,
          packs: (i.inventoryItem?.packRecords || []).map(formatPackOption),
          isDraft: Boolean(i.inventoryItem?.isDraft || i.inventoryItem?.packContent === null),
          catalogStatus: i.inventoryItem?.catalogStatus || 'ACTIVE',
          requestedBaseQty: roundQty(parseFloat(i.requestedBaseQty || 0)),
          requestedPacks: i.requestedPacks !== null ? roundQty(parseFloat(i.requestedPacks)) : null,
          purchasedBaseQty: roundQty(parseFloat(i.purchasedBaseQty || 0)),
          priority: i.priority,
          originTag: i.originTag || '',
          notes: i.notes || ''
        }))
      }))
    );
  } catch (error) {
    console.error('Erro ao listar requisições de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao listar requisições de compra.' });
  }
};

export const createRequisition = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const {
      sector,
      eventLabel,
      neededOn,
      source,
      priority = 'NORMAL',
      notes,
      openQuoteRound = true,
      quoteTitle,
      items = []
    } = req.body || {};

    const cleanSector = String(sector || '').trim().slice(0, 80) || 'Bar';
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um item à lista de necessidade.' });
    }

    const neededDate = parseDateOnlyUtc(neededOn);
    const cleanPriority = ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(String(priority).toUpperCase())
      ? String(priority).toUpperCase()
      : 'NORMAL';

    const outcome = await prisma.$transaction(async (tx) => {
      const invIds = [...new Set(items.map((i) => String(i?.inventoryItemId || '').trim()).filter(Boolean))];
      const dbItems = await tx.inventoryItem.findMany({
        where: { unitId, id: { in: invIds }, isActive: true }
      });
      const invMap = new Map(dbItems.map((i) => [i.id, i]));

      const reqLines = [];
      for (const raw of items) {
        const inv = invMap.get(String(raw?.inventoryItemId || '').trim());
        if (!inv) continue;

        const standardContent =
          inv.packContent !== null && inv.packContent !== undefined
            ? parseFloat(inv.packContent)
            : null;
        const requestedPacks = raw?.requestedPacks ? parsePositiveDecimal(raw.requestedPacks) : null;
        let requestedBaseQty = raw?.requestedBaseQty ? parsePositiveDecimal(raw.requestedBaseQty) : null;

        if (requestedBaseQty === null && requestedPacks !== null && standardContent && standardContent > 0) {
          requestedBaseQty = roundQty(requestedPacks * standardContent);
        }
        if (requestedBaseQty === null) continue;

        reqLines.push({
          inventoryItemId: inv.id,
          requestedBaseQty,
          requestedPacks:
            requestedPacks ??
            (standardContent && standardContent > 0 ? roundQty(requestedBaseQty / standardContent) : null),
          purchasedBaseQty: parseNonNegativeDecimal(raw?.purchasedBaseQty) ?? 0,
          priority: ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(String(raw?.priority || '').toUpperCase())
            ? String(raw.priority).toUpperCase()
            : cleanPriority,
          originTag: raw?.originTag ? String(raw.originTag).trim().slice(0, 60) : (source ? String(source).trim().slice(0, 60) : null),
          notes: raw?.notes ? String(raw.notes).trim().slice(0, 255) : null
        });
      }

      if (reqLines.length === 0) {
        throw { status: 400, message: 'Nenhum item válido com quantidade positiva foi informado.' };
      }

      const requisition = await tx.purchaseRequisition.create({
        data: {
          unitId,
          createdById: actorId,
          sector: cleanSector,
          eventLabel: eventLabel ? String(eventLabel).trim().slice(0, 120) : null,
          neededOn: neededDate,
          source: source ? String(source).trim().slice(0, 60) : 'Manual',
          priority: cleanPriority,
          status: openQuoteRound ? 'QUOTING' : 'OPEN',
          notes: notes ? String(notes).trim().slice(0, 1000) : null,
          items: { create: reqLines }
        }
      });

      let quoteRound = null;
      if (openQuoteRound) {
        const defaultTitle =
          String(quoteTitle || '').trim().slice(0, 160) ||
          `Cotação ${cleanSector}${eventLabel ? ` · ${String(eventLabel).trim()}` : ''}`;

        quoteRound = await tx.quoteRound.create({
          data: {
            unitId,
            requisitionId: requisition.id,
            title: defaultTitle,
            referenceDate: neededDate || new Date(),
            status: 'OPEN',
            notes: notes ? String(notes).trim().slice(0, 1000) : null
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'PROCUREMENT_REQUISITION_CREATED',
          entityType: 'PurchaseRequisition',
          entityId: requisition.id,
          details: {
            sector: cleanSector,
            itemsCount: reqLines.length,
            quoteRoundId: quoteRound?.id || null
          }
        }
      });

      return { requisition, quoteRound };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      requisition: outcome.requisition,
      quoteRound: outcome.quoteRound
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao criar requisição de compra:', error);
    return res.status(500).json({ error: 'Erro interno ao criar lista de necessidade.' });
  }
};
