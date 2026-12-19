import prisma from '../config/db.js';
import {
  roundQty,
  roundMoney,
  normalizeBaseUnit,
  stockQtyToBaseQty,
  baseQtyToStockQty,
  evaluateQuoteRound
} from '../services/procurementEngine.service.js';

const MANAGER_ROLES = ['ADMIN', 'DEVELOPER'];

function parsePositiveDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 100000000) return null;
  return roundQty(num);
}

function parseNonNegativeDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 100000000) return null;
  return roundQty(num);
}

function parseDateOnlyUtc(rawDate) {
  if (!rawDate) return null;
  const str = String(rawDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const parsed = new Date(`${str}T12:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function computeOpenOrderBaseByItem(unitId, txClient = prisma) {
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
                category: true,
                measureUnit: true,
                baseUnit: true,
                packName: true,
                packContent: true,
                catalogStatus: true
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
          category: i.inventoryItem?.category || 'Geral',
          baseUnit: i.inventoryItem?.baseUnit || 'un',
          packName: i.inventoryItem?.packName || 'Unidade',
          packContent: parseFloat(i.inventoryItem?.packContent || 1),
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

        const standardContent = parseFloat(inv.packContent || inv.unitsPerPack || 1);
        const requestedPacks = raw?.requestedPacks ? parsePositiveDecimal(raw.requestedPacks) : null;
        let requestedBaseQty = raw?.requestedBaseQty ? parsePositiveDecimal(raw.requestedBaseQty) : null;

        if (requestedBaseQty === null && requestedPacks !== null) {
          requestedBaseQty = roundQty(requestedPacks * standardContent);
        }
        if (requestedBaseQty === null) continue;

        reqLines.push({
          inventoryItemId: inv.id,
          requestedBaseQty,
          requestedPacks: requestedPacks ?? (standardContent > 0 ? roundQty(requestedBaseQty / standardContent) : null),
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

export const getQuoteRounds = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const rounds = await prisma.quoteRound.findMany({
      where: { unitId },
      include: {
        requisition: {
          include: {
            items: { select: { id: true } }
          }
        },
        _count: {
          select: {
            offers: true,
            purchaseOrders: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return res.json(
      rounds.map((r) => ({
        id: r.id,
        shortCode: `COT-${r.id.slice(0, 6).toUpperCase()}`,
        title: r.title,
        status: r.status,
        referenceDate: r.referenceDate ? r.referenceDate.toISOString().split('T')[0] : '',
        sector: r.requisition?.sector || 'Geral',
        eventLabel: r.requisition?.eventLabel || '',
        priority: r.requisition?.priority || 'NORMAL',
        requisitionId: r.requisitionId || null,
        itemsCount: r.requisition?.items?.length || 0,
        offersCount: r._count?.offers || 0,
        ordersCount: r._count?.purchaseOrders || 0,
        notes: r.notes || '',
        createdAt: r.createdAt.toISOString()
      }))
    );
  } catch (error) {
    console.error('Erro ao listar rodadas de cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao listar rodadas de cotação.' });
  }
};

export const createQuoteRound = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { requisitionId, title, referenceDate, notes } = req.body || {};

    const cleanTitle = String(title || '').trim().slice(0, 160);
    if (!cleanTitle) {
      return res.status(400).json({ error: 'Informe um título para a rodada de cotação.' });
    }

    let linkedReq = null;
    if (requisitionId) {
      linkedReq = await prisma.purchaseRequisition.findFirst({
        where: { id: String(requisitionId), unitId }
      });
      if (!linkedReq) {
        return res.status(404).json({ error: 'Requisição vinculada não encontrada nesta unidade.' });
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const round = await tx.quoteRound.create({
        data: {
          unitId,
          requisitionId: linkedReq?.id || null,
          title: cleanTitle,
          referenceDate: parseDateOnlyUtc(referenceDate) || new Date(),
          status: 'OPEN',
          notes: notes ? String(notes).trim().slice(0, 1000) : null
        }
      });

      if (linkedReq && linkedReq.status === 'OPEN') {
        await tx.purchaseRequisition.update({
          where: { id: linkedReq.id },
          data: { status: 'QUOTING' }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'PROCUREMENT_QUOTE_ROUND_CREATED',
          entityType: 'QuoteRound',
          entityId: round.id,
          details: { title: cleanTitle, requisitionId: linkedReq?.id || null }
        }
      });

      return round;
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({ success: true, quoteRound: created });
  } catch (error) {
    console.error('Erro ao criar rodada de cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao criar rodada de cotação.' });
  }
};

export const getQuoteRoundDetail = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;
    const planningMode = req.query.planningMode === 'OPERATIONAL' ? 'OPERATIONAL' : 'EXCEL_V06';
    const rankingMode = req.query.rankingMode === 'EFFECTIVE_COST' ? 'EFFECTIVE_COST' : 'V06_UNIT_BASE';

    const round = await prisma.quoteRound.findFirst({
      where: { id, unitId },
      include: {
        requisition: {
          include: {
            createdBy: { select: { name: true } },
            items: {
              include: { inventoryItem: true }
            }
          }
        },
        offers: {
          include: {
            supplier: true,
            inventoryItem: true,
            decidedBy: { select: { name: true } }
          },
          orderBy: { createdAt: 'asc' }
        },
        purchaseOrders: {
          include: { supplier: true },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!round) {
      return res.status(404).json({ error: 'Rodada de cotação não encontrada nesta unidade.' });
    }

    const openOrderBaseByItemId = await computeOpenOrderBaseByItem(unitId);

    const evaluation = evaluateQuoteRound({
      round,
      requisitionItems: round.requisition?.items || [],
      offers: round.offers || [],
      openOrderBaseByItemId,
      planningMode,
      rankingMode
    });

    return res.json({
      round: {
        id: round.id,
        shortCode: `COT-${round.id.slice(0, 6).toUpperCase()}`,
        title: round.title,
        status: round.status,
        referenceDate: round.referenceDate ? round.referenceDate.toISOString().split('T')[0] : '',
        notes: round.notes || '',
        requisitionId: round.requisitionId || null,
        sector: round.requisition?.sector || 'Geral',
        eventLabel: round.requisition?.eventLabel || '',
        priority: round.requisition?.priority || 'NORMAL',
        createdAt: round.createdAt.toISOString(),
        purchaseOrders: (round.purchaseOrders || []).map((po) => ({
          id: po.id,
          shortCode: po.externalRef || `PO-${po.id.slice(0, 6).toUpperCase()}`,
          supplier: po.supplier?.name || 'Fornecedor',
          status: po.status,
          createdAt: po.createdAt.toISOString()
        }))
      },
      evaluation
    });
  } catch (error) {
    console.error('Erro ao carregar detalhes da cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao avaliar rodada de cotação.' });
  }
};

export const saveQuoteOffer = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id: quoteRoundId } = req.params;
    const data = req.body || {};

    const round = await prisma.quoteRound.findFirst({
      where: { id: quoteRoundId, unitId }
    });
    if (!round) {
      return res.status(404).json({ error: 'Rodada de cotação não encontrada.' });
    }
    if (round.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Não é possível adicionar ofertas a uma rodada cancelada.' });
    }

    const inventoryItem = await prisma.inventoryItem.findFirst({
      where: { id: String(data.inventoryItemId || '').trim(), unitId, isActive: true }
    });
    if (!inventoryItem) {
      return res.status(404).json({ error: 'Insumo não encontrado no estoque ativo.' });
    }

    const offeredPackContent = parsePositiveDecimal(data.offeredPackContent);
    const packPrice = parsePositiveDecimal(data.packPrice);
    if (offeredPackContent === null || packPrice === null) {
      return res.status(400).json({ error: 'Conteúdo da embalagem ofertada e preço devem ser maiores que zero.' });
    }

    const normalizedUnit = normalizeBaseUnit(data.baseUnit || inventoryItem.baseUnit);
    if (!normalizedUnit) {
      return res.status(400).json({ error: 'Unidade-base inválida. Utilize ml, g ou un.' });
    }

    const freightCost = parseNonNegativeDecimal(data.freightCost) ?? 0;
    const discountAmount = parseNonNegativeDecimal(data.discountAmount) ?? 0;
    const minOrderValue =
      data.minOrderValue === '' || data.minOrderValue === null || data.minOrderValue === undefined
        ? null
        : parseNonNegativeDecimal(data.minOrderValue);
    const leadTimeDays =
      data.leadTimeDays === '' || data.leadTimeDays === null || data.leadTimeDays === undefined
        ? null
        : parseInt(String(data.leadTimeDays), 10);

    const availability = ['UNKNOWN', 'AVAILABLE', 'UNAVAILABLE'].includes(String(data.availability || '').toUpperCase())
      ? String(data.availability).toUpperCase()
      : 'UNKNOWN';
    const status = ['ACTIVE', 'HISTORICAL', 'DISCARDED'].includes(String(data.status || '').toUpperCase())
      ? String(data.status).toUpperCase()
      : 'ACTIVE';
    const validUntil = parseDateOnlyUtc(data.validUntil);

    const saved = await prisma.$transaction(async (tx) => {
      let supplierId = String(data.supplierId || '').trim();
      if (supplierId) {
        const sup = await tx.supplier.findFirst({ where: { id: supplierId, unitId } });
        if (!sup) throw { status: 404, message: 'Fornecedor não encontrado nesta unidade.' };
      } else {
        const cleanSupplierName = String(data.supplierName || '').trim().slice(0, 120);
        if (!cleanSupplierName) {
          throw { status: 400, message: 'Selecione ou informe o fornecedor da oferta.' };
        }
        let sup = await tx.supplier.findFirst({ where: { unitId, name: cleanSupplierName } });
        if (!sup) {
          sup = await tx.supplier.create({ data: { unitId, name: cleanSupplierName } });
        }
        supplierId = sup.id;
      }

      let requisitionItemId = data.requisitionItemId ? String(data.requisitionItemId).trim() : null;
      if (requisitionItemId && requisitionItemId.startsWith('synth-')) {
        requisitionItemId = null;
      }
      if (!requisitionItemId && round.requisitionId) {
        const reqItem = await tx.purchaseRequisitionItem.findFirst({
          where: { requisitionId: round.requisitionId, inventoryItemId: inventoryItem.id }
        });
        requisitionItemId = reqItem?.id || null;
      }

      const payload = {
        quoteRoundId: round.id,
        requisitionItemId,
        inventoryItemId: inventoryItem.id,
        supplierId,
        offeredPackName: data.offeredPackName ? String(data.offeredPackName).trim().slice(0, 60) : (inventoryItem.packName || 'Embalagem'),
        offeredPackContent,
        baseUnit: normalizedUnit,
        packPrice,
        freightCost,
        discountAmount,
        minOrderValue,
        leadTimeDays: Number.isInteger(leadTimeDays) && leadTimeDays >= 0 ? leadTimeDays : null,
        availability,
        validUntil,
        status,
        isCompatible: data.isCompatible !== false,
        sourceTag: data.sourceTag ? String(data.sourceTag).trim().slice(0, 60) : 'Manual',
        notes: data.notes ? String(data.notes).trim().slice(0, 255) : null
      };

      let offer;
      if (data.id) {
        const existing = await tx.quoteOffer.findFirst({
          where: { id: String(data.id), quoteRoundId: round.id }
        });
        if (!existing) throw { status: 404, message: 'Oferta não encontrada nesta rodada.' };
        offer = await tx.quoteOffer.update({
          where: { id: existing.id },
          data: payload
        });
      } else {
        offer = await tx.quoteOffer.create({ data: payload });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: data.id ? 'PROCUREMENT_OFFER_UPDATED' : 'PROCUREMENT_OFFER_CREATED',
          entityType: 'QuoteOffer',
          entityId: offer.id,
          details: {
            quoteRoundId: round.id,
            inventoryItemId: inventoryItem.id,
            supplierId,
            packPrice,
            offeredPackContent,
            availability
          }
        }
      });

      return offer;
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(data.id ? 200 : 201).json({ success: true, offer: saved });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao salvar oferta de cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar oferta de cotação.' });
  }
};

export const deleteQuoteOffer = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { offerId } = req.params;

    const existing = await prisma.quoteOffer.findFirst({
      where: { id: offerId, quoteRound: { unitId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Oferta não encontrada.' });
    }

    await prisma.quoteOffer.delete({ where: { id: existing.id } });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao remover oferta:', error);
    return res.status(500).json({ error: 'Erro interno ao remover oferta.' });
  }
};

export const selectQuoteOffer = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { offerId } = req.params;
    const { selectionReason = '', confirmAvailability = false, validUntil = null, clearSelection = false } = req.body || {};

    const existing = await prisma.quoteOffer.findFirst({
      where: { id: offerId, quoteRound: { unitId } }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Oferta não encontrada nesta unidade.' });
    }

    await prisma.$transaction(async (tx) => {
      // Limpa seleção manual anterior para o mesmo item nesta rodada
      await tx.quoteOffer.updateMany({
        where: {
          quoteRoundId: existing.quoteRoundId,
          inventoryItemId: existing.inventoryItemId,
          ...(existing.requisitionItemId ? { requisitionItemId: existing.requisitionItemId } : {})
        },
        data: {
          isSelected: false,
          selectionReason: null,
          decidedById: null,
          decidedAt: null
        }
      });

      if (!clearSelection) {
        const parsedValid = parseDateOnlyUtc(validUntil);
        await tx.quoteOffer.update({
          where: { id: existing.id },
          data: {
            isSelected: true,
            selectionReason: String(selectionReason || 'Seleção manual aprovada').trim().slice(0, 255),
            decidedById: actorId,
            decidedAt: new Date(),
            ...(confirmAvailability
              ? {
                  availability: 'AVAILABLE',
                  validUntil: parsedValid || existing.validUntil || new Date(Date.now() + 7 * 86400000)
                }
              : {})
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: clearSelection ? 'PROCUREMENT_OFFER_SELECTION_CLEARED' : 'PROCUREMENT_OFFER_SELECTED',
          entityType: 'QuoteOffer',
          entityId: existing.id,
          details: {
            quoteRoundId: existing.quoteRoundId,
            selectionReason: String(selectionReason || '').trim(),
            confirmAvailability: Boolean(confirmAvailability)
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao selecionar oferta:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar decisão na cotação.' });
  }
};

export const generateOrdersFromQuoteRound = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const effectiveRole = req.user.effectiveRole || req.user.role;
    const isManager = MANAGER_ROLES.includes(effectiveRole);

    const { id: quoteRoundId } = req.params;
    const {
      planningMode = 'EXCEL_V06',
      rankingMode = 'V06_UNIT_BASE',
      supplierIds = null,
      allowProvisional = false,
      expectedDate = null
    } = req.body || {};

    const round = await prisma.quoteRound.findFirst({
      where: { id: quoteRoundId, unitId },
      include: {
        requisition: {
          include: {
            items: { include: { inventoryItem: true } }
          }
        },
        offers: {
          include: {
            supplier: true,
            inventoryItem: true,
            decidedBy: { select: { name: true } }
          },
          orderBy: { createdAt: 'asc' }
        }
      }
    });

    if (!round) {
      return res.status(404).json({ error: 'Rodada de cotação não encontrada.' });
    }
    if (round.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Rodada cancelada não pode gerar pedidos.' });
    }

    const openOrderBaseByItemId = await computeOpenOrderBaseByItem(unitId);

    const evaluation = evaluateQuoteRound({
      round,
      requisitionItems: round.requisition?.items || [],
      offers: round.offers || [],
      openOrderBaseByItemId,
      planningMode: planningMode === 'OPERATIONAL' ? 'OPERATIONAL' : 'EXCEL_V06',
      rankingMode: rankingMode === 'EFFECTIVE_COST' ? 'EFFECTIVE_COST' : 'V06_UNIT_BASE'
    });

    const supplierFilter = Array.isArray(supplierIds) && supplierIds.length > 0 ? new Set(supplierIds) : null;

    const linesToOrder = evaluation.lines.filter((line) => {
      if (!line.chosenOffer || !line.chosenOffer.eligible) return false;
      if (line.activeDemandBase <= 0 || line.chosenOffer.packsToOrder <= 0) return false;
      if (line.blockedByCatalog) return false;
      if (line.blockedByProvisional && !(allowProvisional && isManager)) return false;
      if (supplierFilter && !supplierFilter.has(line.chosenOffer.supplierId)) return false;
      return true;
    });

    if (linesToOrder.length === 0) {
      return res.status(400).json({
        error:
          'Nenhuma linha pronta para gerar pedido. Verifique itens sem cotação elegível, status cadastral (Revisar/Futuro/Inativo) ou ofertas provisórias sem disponibilidade/validade confirmadas.'
      });
    }

    const groupedBySupplier = new Map();
    for (const line of linesToOrder) {
      const supId = line.chosenOffer.supplierId;
      if (!groupedBySupplier.has(supId)) {
        groupedBySupplier.set(supId, []);
      }
      groupedBySupplier.get(supId).push(line);
    }

    const parsedExpectedDate = parseDateOnlyUtc(expectedDate);

    const createdOrders = await prisma.$transaction(async (tx) => {
      const ordersCreated = [];

      for (const [supplierId, supLines] of groupedBySupplier.entries()) {
        const orderLinesPayload = [];
        let totalFreight = 0;
        let totalDiscount = 0;

        for (const line of supLines) {
          const offer = line.chosenOffer;
          const invItem = round.requisition?.items?.find((ri) => ri.inventoryItemId === line.inventoryItemId)?.inventoryItem
            || round.offers.find((o) => o.inventoryItemId === line.inventoryItemId)?.inventoryItem;

          const stockQty = baseQtyToStockQty(offer.deliveredBaseQty, invItem);
          const contractedUnitCost = stockQty > 0 ? roundQty(offer.merchandiseTotal / stockQty) : offer.packPrice;

          totalFreight = roundMoney(totalFreight + offer.freightCost);
          totalDiscount = roundMoney(totalDiscount + offer.discountAmount);

          orderLinesPayload.push({
            inventoryItemId: line.inventoryItemId,
            quoteOfferId: offer.id,
            quantity: stockQty > 0 ? stockQty : offer.packsToOrder,
            unitCost: contractedUnitCost,
            orderedPacks: offer.packsToOrder,
            packName: offer.offeredPackName,
            packContent: offer.offeredPackContent,
            packPrice: offer.packPrice,
            notes: line.isManualDecision && offer.selectionReason
              ? `Decisão manual: ${offer.selectionReason}`
              : `Cotação ${round.title} (${planningMode})`
          });

          // Atualiza purchasedBaseQty na linha da requisição
          if (!line.isSynthetic) {
            await tx.purchaseRequisitionItem.update({
              where: { id: line.id },
              data: {
                purchasedBaseQty: {
                  increment: offer.deliveredBaseQty
                }
              }
            });
          }
        }

        const po = await tx.purchaseOrder.create({
          data: {
            unitId,
            supplierId,
            quoteRoundId: round.id,
            expectedDate: parsedExpectedDate,
            status: 'ORDERED',
            approvedById: isManager ? actorId : null,
            approvedAt: isManager ? new Date() : null,
            freightCost: totalFreight,
            discountAmount: totalDiscount,
            conditionsSnapshot: {
              quoteRoundId: round.id,
              quoteRoundTitle: round.title,
              planningMode,
              rankingMode,
              referenceDate: evaluation.referenceDate,
              allowProvisional: Boolean(allowProvisional && isManager)
            },
            notes: `Gerado a partir da rodada ${round.title}`,
            purchaseOrderItemRecords: {
              create: orderLinesPayload
            }
          },
          include: {
            supplier: true,
            purchaseOrderItemRecords: true
          }
        });

        ordersCreated.push({
          id: po.id,
          shortCode: `PO-${po.id.slice(0, 6).toUpperCase()}`,
          supplier: po.supplier?.name || 'Fornecedor',
          itemsCount: po.purchaseOrderItemRecords.length
        });
      }

      await tx.quoteRound.update({
        where: { id: round.id },
        data: { status: 'ORDERED' }
      });

      if (round.requisitionId) {
        await tx.purchaseRequisition.update({
          where: { id: round.requisitionId },
          data: { status: 'ORDERED' }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'PROCUREMENT_ORDERS_GENERATED_FROM_QUOTE',
          entityType: 'QuoteRound',
          entityId: round.id,
          details: {
            ordersCount: ordersCreated.length,
            linesCount: linesToOrder.length,
            planningMode,
            rankingMode
          }
        }
      });

      return ordersCreated;
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      orders: createdOrders
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao gerar pedidos a partir da cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao gerar pedidos de compra.' });
  }
};
