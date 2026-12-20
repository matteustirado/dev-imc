import prisma from '../../config/db.js';
import {
  normalizeBaseUnit,
  normalizeRankingMode,
  baseQtyToStockQty,
  evaluateQuoteRound
} from '../../services/procurementEngine.service.js';
import {
  MANAGER_ROLES,
  roundQty,
  roundMoney,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  parseDateOnlyUtc,
  formatPackOption,
  computeOpenOrderBaseByItem
} from './stock.helpers.js';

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
    const rankingMode = normalizeRankingMode(req.query.rankingMode);

    const round = await prisma.quoteRound.findFirst({
      where: { id, unitId },
      include: {
        requisition: {
          include: {
            createdBy: { select: { name: true } },
            items: {
              include: {
                inventoryItem: {
                  include: {
                    packRecords: {
                      where: { isActive: true },
                      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
                    }
                  }
                }
              }
            }
          }
        },
        offers: {
          include: {
            supplier: true,
            inventoryItemPack: true,
            inventoryItem: {
              include: {
                packRecords: {
                  where: { isActive: true },
                  orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
                }
              }
            },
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
      planningMode: 'EXCEL_V06',
      rankingMode
    });

    const itemMetaMap = new Map();
    for (const ri of round.requisition?.items || []) {
      if (ri.inventoryItem) itemMetaMap.set(ri.inventoryItemId, ri.inventoryItem);
    }
    for (const o of round.offers || []) {
      if (o.inventoryItem && !itemMetaMap.has(o.inventoryItemId)) {
        itemMetaMap.set(o.inventoryItemId, o.inventoryItem);
      }
    }

    const offerPackIdMap = new Map(
      (round.offers || []).map((o) => [o.id, o.inventoryItemPackId || null])
    );

    evaluation.lines = evaluation.lines.map((line) => {
      const inv = itemMetaMap.get(line.inventoryItemId);
      return {
        ...line,
        brand: inv?.brand || '',
        variant: inv?.variant || '',
        packs: (inv?.packRecords || []).map(formatPackOption),
        offers: (line.offers || []).map((o) => ({
          ...o,
          inventoryItemPackId: offerPackIdMap.get(o.id) || null
        }))
      };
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

export const cancelQuoteRound = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const reason = String(req.body?.reason || '').trim().slice(0, 255);

    const round = await prisma.quoteRound.findFirst({
      where: { id, unitId },
      include: {
        purchaseOrders: {
          where: { status: { not: 'CANCELLED' } },
          select: { id: true }
        }
      }
    });

    if (!round) {
      return res.status(404).json({ error: 'Rodada de cotação não encontrada nesta unidade.' });
    }
    if (round.status === 'CANCELLED') {
      return res.status(409).json({ error: 'Esta rodada de cotação já está cancelada.' });
    }
    if (round.purchaseOrders.length > 0) {
      return res.status(409).json({
        error: 'Esta rodada já possui pedido(s) de compra ativos vinculados. Cancele os pedidos antes de cancelar a rodada.'
      });
    }

    await prisma.$transaction(async (tx) => {
      const nextNotes = reason
        ? [round.notes, `Cancelada: ${reason}`].filter(Boolean).join('\n').slice(0, 1000)
        : round.notes;

      await tx.quoteRound.update({
        where: { id: round.id },
        data: {
          status: 'CANCELLED',
          notes: nextNotes
        }
      });

      if (round.requisitionId) {
        const otherActiveRounds = await tx.quoteRound.count({
          where: {
            requisitionId: round.requisitionId,
            id: { not: round.id },
            status: { not: 'CANCELLED' }
          }
        });

        if (otherActiveRounds === 0) {
          await tx.purchaseRequisition.update({
            where: { id: round.requisitionId },
            data: { status: 'CANCELLED' }
          });
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'PROCUREMENT_QUOTE_ROUND_CANCELLED',
          entityType: 'QuoteRound',
          entityId: round.id,
          details: {
            title: round.title,
            reason: reason || null
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao cancelar rodada de cotação:', error);
    return res.status(500).json({ error: 'Erro interno ao cancelar rodada de cotação.' });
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

    let selectedPack = null;
    const rawPackId = String(data.inventoryItemPackId || '').trim();
    if (rawPackId) {
      selectedPack = await prisma.inventoryItemPack.findFirst({
        where: { id: rawPackId, inventoryItemId: inventoryItem.id, isActive: true }
      });
      if (!selectedPack) {
        return res.status(404).json({ error: 'Embalagem de compra selecionada não encontrada para este insumo.' });
      }
    }

    const packContentFromRecord =
      selectedPack?.packContent !== null && selectedPack?.packContent !== undefined
        ? parsePositiveDecimal(selectedPack.packContent)
        : null;

    const offeredPackContent = parsePositiveDecimal(data.offeredPackContent) ?? packContentFromRecord;
    const packPrice = parsePositiveDecimal(data.packPrice);

    if (offeredPackContent === null) {
      return res.status(400).json({
        error: selectedPack
          ? `A embalagem "${selectedPack.packName}" está sem conteúdo confirmado. Informe o conteúdo real na unidade-base ou confirme a embalagem no cadastro.`
          : 'Conteúdo da embalagem ofertada deve ser maior que zero.'
      });
    }

    if (packPrice === null) {
      return res.status(400).json({ error: 'Preço da embalagem deve ser maior que zero.' });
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
        inventoryItemPackId: selectedPack?.id || null,
        supplierId,
        offeredPackName:
          data.offeredPackName
            ? String(data.offeredPackName).trim().slice(0, 60)
            : selectedPack?.packName || inventoryItem.packName || 'Embalagem',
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
            inventoryItemPackId: selectedPack?.id || null,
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
      supplierIds = null,
      allowProvisional = false,
      expectedDate = null,
      rankingMode: rawRankingMode = 'EFFECTIVE_COST'
    } = req.body || {};

    const rankingMode = normalizeRankingMode(rawRankingMode);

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
      planningMode: 'EXCEL_V06',
      rankingMode
    });

    const offerById = new Map((round.offers || []).map((o) => [o.id, o]));
    const supplierFilter = Array.isArray(supplierIds) && supplierIds.length > 0 ? new Set(supplierIds) : null;

    const linesToOrder = evaluation.lines.filter((line) => {
      if (!line.chosenOffer || !line.chosenOffer.eligible) return false;
      if (line.activeDemandBase <= 0 || line.chosenOffer.packsToOrder <= 0) return false;
      if (line.isDraft) return false;
      if (line.blockedByCatalog) return false;
      if (line.blockedByProvisional && !(allowProvisional && isManager)) return false;
      if (supplierFilter && !supplierFilter.has(line.chosenOffer.supplierId)) return false;
      return true;
    });

    if (linesToOrder.length === 0) {
      return res.status(400).json({
        error:
          'Nenhuma linha pronta para gerar pedido. Ofertas provisórias (Preço a confirmar), itens sem cotação ou insumos em rascunho sem embalagem confirmada não viram pedido automaticamente.'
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
          const rawOffer = offerById.get(offer.id);
          const invItem =
            round.requisition?.items?.find((ri) => ri.inventoryItemId === line.inventoryItemId)?.inventoryItem ||
            round.offers.find((o) => o.inventoryItemId === line.inventoryItemId)?.inventoryItem;

          const stockQty = baseQtyToStockQty(offer.deliveredBaseQty, invItem);
          const contractedUnitCost = stockQty > 0 ? roundQty(offer.merchandiseTotal / stockQty) : offer.packPrice;

          totalFreight = roundMoney(totalFreight + offer.freightCost);
          totalDiscount = roundMoney(totalDiscount + offer.discountAmount);

          orderLinesPayload.push({
            inventoryItemId: line.inventoryItemId,
            inventoryItemPackId: rawOffer?.inventoryItemPackId || null,
            quoteOfferId: offer.id,
            quantity: stockQty > 0 ? stockQty : offer.packsToOrder,
            unitCost: contractedUnitCost,
            orderedPacks: offer.packsToOrder,
            packName: offer.offeredPackName,
            packContent: offer.offeredPackContent,
            packPrice: offer.packPrice,
            notes: line.isManualDecision && offer.selectionReason
              ? `Decisão manual: ${offer.selectionReason}`
              : `Cotação ${round.title} (${rankingMode === 'EFFECTIVE_COST' ? 'Menor Desembolso' : 'Menor Preço/Base'})`
          });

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
              referenceDate: evaluation.referenceDate,
              rankingMode,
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
