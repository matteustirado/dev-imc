const ALLOWED_BASE_UNITS = new Set(['ml', 'g', 'un']);
const BLOCKED_CATALOG_STATUSES = new Set(['REVIEW', 'INACTIVE', 'FUTURE', 'ALTERNATIVE']);

export function roundQty(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 10000) / 10000;
}

export function roundMoney(val) {
  return Number((Number(val || 0) + Number.EPSILON).toFixed(2));
}

export function normalizeBaseUnit(raw) {
  const clean = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

  if (!clean || clean === 'a definir' || clean === 'indefinido') return null;
  if (clean === 'un' || clean === 'und' || clean === 'unid' || clean === 'unidade' || clean === 'unidades') {
    return 'un';
  }
  if (clean === 'ml') return 'ml';
  if (clean === 'g' || clean === 'gr' || clean === 'grama' || clean === 'gramas') return 'g';
  return ALLOWED_BASE_UNITS.has(clean) ? clean : null;
}

export function stockQtyToBaseQty(stockQty, item) {
  const qty = Number(stockQty || 0);
  if (qty <= 0) return 0;

  const measure = String(item?.measureUnit || 'UN').trim().toLowerCase();
  const baseUnit = normalizeBaseUnit(item?.baseUnit) || 'un';
  const packContent = item?.packContent !== null && item?.packContent !== undefined
    ? Number(item.packContent)
    : Number(item?.unitsPerPack || 0);

  if (baseUnit === 'ml') {
    if (measure === 'ml') return roundQty(qty);
    if (measure === 'l' || measure === 'litro' || measure === 'litros') return roundQty(qty * 1000);
    return roundQty(qty * (packContent > 0 ? packContent : 1));
  }

  if (baseUnit === 'g') {
    if (measure === 'g' || measure === 'gramas') return roundQty(qty);
    if (measure === 'kg') return roundQty(qty * 1000);
    return roundQty(qty * (packContent > 0 ? packContent : 1));
  }

  return roundQty(qty);
}

export function baseQtyToStockQty(baseQty, item) {
  const qty = Number(baseQty || 0);
  if (qty <= 0) return 0;

  const measure = String(item?.measureUnit || 'UN').trim().toLowerCase();
  const baseUnit = normalizeBaseUnit(item?.baseUnit) || 'un';
  const packContent = item?.packContent !== null && item?.packContent !== undefined
    ? Number(item.packContent)
    : Number(item?.unitsPerPack || 0);

  if (baseUnit === 'ml') {
    if (measure === 'ml') return roundQty(qty);
    if (measure === 'l' || measure === 'litro' || measure === 'litros') return roundQty(qty / 1000);
    return roundQty(packContent > 0 ? qty / packContent : qty);
  }

  if (baseUnit === 'g') {
    if (measure === 'g' || measure === 'gramas') return roundQty(qty);
    if (measure === 'kg') return roundQty(qty / 1000);
    return roundQty(packContent > 0 ? qty / packContent : qty);
  }

  return roundQty(qty);
}

function toUtcDayStart(dateValue) {
  if (!dateValue) return null;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function pricePositive(val) {
  return Number.isFinite(val) && val > 0;
}

export function evaluateOfferEligibility(offer, item, referenceDate = new Date()) {
  const reasons = [];
  const itemBaseUnit = normalizeBaseUnit(item?.baseUnit);
  const offerBaseUnit = normalizeBaseUnit(offer?.baseUnit);
  const content = Number(offer?.offeredPackContent || 0);
  const price = Number(offer?.packPrice || 0);

  if (!offer?.isCompatible) reasons.push('Oferta marcada como incompatível');
  if (offer?.status !== 'ACTIVE') reasons.push(`Status da oferta: ${offer?.status || 'INATIVA'}`);
  if (!itemBaseUnit || !offerBaseUnit || itemBaseUnit !== offerBaseUnit) {
    reasons.push(`Unidade-base divergente (${offerBaseUnit || '?'} ≠ ${itemBaseUnit || '?'})`);
  }
  if (!(content > 0)) reasons.push('Conteúdo da embalagem não informado ou zero');
  if (!(price > 0)) reasons.push('Preço da embalagem não informado ou zero');
  if (offer?.availability === 'UNAVAILABLE') reasons.push('Marcada como indisponível');

  const refDay = toUtcDayStart(referenceDate);
  const validDay = toUtcDayStart(offer?.validUntil);
  if (validDay !== null && refDay !== null && validDay < refDay) {
    reasons.push('Cotação vencida na data de referência');
  }

  const isProvisional = offer?.availability === 'UNKNOWN' || validDay === null;

  return {
    eligible: reasons.length === 0,
    isProvisional,
    reasons
  };
}

export function deriveItemQuoteStatus(item, activeOffers = [], referenceDate = new Date()) {
  const eligible = [];

  for (const offer of activeOffers) {
    const check = evaluateOfferEligibility(offer, item, referenceDate);
    if (!check.eligible) continue;

    const content = Number(offer.offeredPackContent || 0);
    const price = Number(offer.packPrice || 0);
    if (!(content > 0) || !(price > 0)) continue;

    eligible.push({
      id: offer.id,
      supplierName: offer.supplier?.name || 'Fornecedor',
      offeredPackName: offer.offeredPackName || item?.packName || 'Embalagem',
      offeredPackContent: roundQty(content),
      packPrice: roundMoney(price),
      unitBasePrice: roundQty(price / content),
      isProvisional: check.isProvisional,
      availability: offer.availability,
      validUntil: offer.validUntil ? new Date(offer.validUntil).toISOString().split('T')[0] : null,
      createdAtMs: offer.createdAt ? new Date(offer.createdAt).getTime() : 0
    });
  }

  if (eligible.length === 0) {
    return { quoteStatus: 'NO_QUOTE', bestOffer: null, activeOffersCount: activeOffers.length };
  }

  eligible.sort((a, b) => {
    if (a.unitBasePrice !== b.unitBasePrice) return a.unitBasePrice - b.unitBasePrice;
    return a.createdAtMs - b.createdAtMs;
  });

  const bestOffer = eligible[0];
  return {
    quoteStatus: bestOffer.isProvisional ? 'PRICE_TO_CONFIRM' : 'QUOTED',
    bestOffer,
    activeOffersCount: activeOffers.length
  };
}

function computeOfferMetrics(offer, item, demandBaseQty, referenceDate) {
  const eligibility = evaluateOfferEligibility(offer, item, referenceDate);
  const content = Number(offer.offeredPackContent || 0);
  const packPrice = Number(offer.packPrice || 0);
  const freightCost = Number(offer.freightCost || 0);
  const discountAmount = Number(offer.discountAmount || 0);
  const standardPackContent =
    item?.packContent !== null && item?.packContent !== undefined
      ? Number(item.packContent)
      : null;

  const unitBasePrice = content > 0 && pricePositive(packPrice) ? roundQty(packPrice / content) : null;
  const standardPackEquivalent =
    unitBasePrice !== null && standardPackContent !== null && standardPackContent > 0
      ? roundMoney(unitBasePrice * standardPackContent)
      : null;

  const packsToOrder =
    eligibility.eligible && demandBaseQty > 0 && content > 0
      ? Math.ceil(demandBaseQty / content)
      : 0;

  const merchandiseTotal = packsToOrder > 0 ? roundMoney(packsToOrder * packPrice) : 0;
  const effectiveTotal =
    packsToOrder > 0 ? roundMoney(Math.max(0, merchandiseTotal + freightCost - discountAmount)) : 0;

  const supplierMinOrder =
    offer.minOrderValue !== null && offer.minOrderValue !== undefined
      ? Number(offer.minOrderValue)
      : offer.supplier?.minOrderValue !== null && offer.supplier?.minOrderValue !== undefined
        ? Number(offer.supplier.minOrderValue)
        : null;

  const deliveredBaseQty = packsToOrder > 0 ? roundQty(packsToOrder * content) : 0;
  const surplusBaseQty = packsToOrder > 0 ? roundQty(Math.max(0, deliveredBaseQty - demandBaseQty)) : 0;

  return {
    id: offer.id,
    supplierId: offer.supplierId,
    supplierName: offer.supplier?.name || 'Fornecedor',
    supplierBranch: offer.supplier?.branchName || null,
    offeredPackName: offer.offeredPackName || item?.packName || 'Embalagem',
    offeredPackContent: roundQty(content),
    baseUnit: offer.baseUnit,
    packPrice: roundMoney(packPrice),
    freightCost: roundMoney(freightCost),
    discountAmount: roundMoney(discountAmount),
    minOrderValue: supplierMinOrder !== null ? roundMoney(supplierMinOrder) : null,
    leadTimeDays: offer.leadTimeDays ?? offer.supplier?.leadTimeDays ?? null,
    availability: offer.availability,
    validUntil: offer.validUntil ? new Date(offer.validUntil).toISOString().split('T')[0] : null,
    status: offer.status,
    isCompatible: Boolean(offer.isCompatible),
    isSelected: Boolean(offer.isSelected),
    selectionReason: offer.selectionReason || '',
    decidedByName: offer.decidedBy?.name || null,
    decidedAt: offer.decidedAt ? new Date(offer.decidedAt).toISOString() : null,
    sourceTag: offer.sourceTag || '',
    notes: offer.notes || '',
    createdAt: offer.createdAt ? new Date(offer.createdAt).toISOString() : null,
    eligible: eligibility.eligible,
    isProvisional: eligibility.isProvisional,
    ineligibleReasons: eligibility.reasons,
    unitBasePrice,
    standardPackEquivalent,
    packsToOrder,
    deliveredBaseQty,
    surplusBaseQty,
    merchandiseTotal,
    effectiveTotal,
    belowMinOrder: supplierMinOrder !== null && merchandiseTotal > 0 && merchandiseTotal < supplierMinOrder
  };
}

function sortByUnitBase(a, b) {
  if (a.unitBasePrice !== b.unitBasePrice) return a.unitBasePrice - b.unitBasePrice;
  const tA = a.createdAt ? Date.parse(a.createdAt) : 0;
  const tB = b.createdAt ? Date.parse(b.createdAt) : 0;
  if (tA !== tB) return tA - tB;
  return String(a.id).localeCompare(String(b.id));
}

function sortByEffectiveCost(a, b) {
  if (a.effectiveTotal !== b.effectiveTotal) return a.effectiveTotal - b.effectiveTotal;
  if (a.merchandiseTotal !== b.merchandiseTotal) return a.merchandiseTotal - b.merchandiseTotal;
  if (a.surplusBaseQty !== b.surplusBaseQty) return a.surplusBaseQty - b.surplusBaseQty;
  return sortByUnitBase(a, b);
}

export function normalizeRankingMode(raw) {
  const clean = String(raw || '').trim().toUpperCase();
  if (clean === 'V06_UNIT_BASE' || clean === 'UNIT_BASE') return 'V06_UNIT_BASE';
  return 'EFFECTIVE_COST';
}

export function evaluateQuoteRound({
  round,
  requisitionItems = [],
  offers = [],
  openOrderBaseByItemId = new Map(),
  planningMode = 'EXCEL_V06',
  rankingMode: rawRankingMode = 'EFFECTIVE_COST'
}) {
  const rankingMode = normalizeRankingMode(rawRankingMode);
  const referenceDate = round?.referenceDate ? new Date(round.referenceDate) : new Date();
  const sectorFallback = round?.requisition?.sector || 'Geral';

  const offersByReqItemId = new Map();
  const offersByInvItemId = new Map();

  for (const offer of offers) {
    if (offer.requisitionItemId) {
      if (!offersByReqItemId.has(offer.requisitionItemId)) {
        offersByReqItemId.set(offer.requisitionItemId, []);
      }
      offersByReqItemId.get(offer.requisitionItemId).push(offer);
    }
    if (!offersByInvItemId.has(offer.inventoryItemId)) {
      offersByInvItemId.set(offer.inventoryItemId, []);
    }
    offersByInvItemId.get(offer.inventoryItemId).push(offer);
  }

  let sourceLines = requisitionItems;
  if (sourceLines.length === 0 && offers.length > 0) {
    const seenInv = new Map();
    for (const offer of offers) {
      if (!seenInv.has(offer.inventoryItemId) && offer.inventoryItem) {
        const fallbackBase =
          offer.inventoryItem.packContent !== null && offer.inventoryItem.packContent !== undefined
            ? Number(offer.inventoryItem.packContent)
            : Number(offer.offeredPackContent || 1);

        seenInv.set(offer.inventoryItemId, {
          id: `synth-${offer.inventoryItemId}`,
          isSynthetic: true,
          inventoryItemId: offer.inventoryItemId,
          inventoryItem: offer.inventoryItem,
          requestedBaseQty: fallbackBase,
          requestedPacks: null,
          purchasedBaseQty: 0,
          priority: 'NORMAL',
          originTag: offer.sourceTag || null,
          notes: ''
        });
      }
    }
    sourceLines = Array.from(seenInv.values());
  }

  const remainingStockCreditByItem = new Map();
  const remainingOpenPoCreditByItem = new Map();

  const evaluatedLines = sourceLines.map((line) => {
    const item = line.inventoryItem;
    const isDraftItem = Boolean(item?.isDraft || item?.packContent === null || item?.packContent === undefined);
    const requestedBaseQty = roundQty(parseFloat(line.requestedBaseQty || 0));
    const purchasedBaseQty = roundQty(parseFloat(line.purchasedBaseQty || 0));
    const excelBalanceBase = roundQty(Math.max(0, requestedBaseQty - purchasedBaseQty));

    if (!remainingStockCreditByItem.has(line.inventoryItemId)) {
      remainingStockCreditByItem.set(
        line.inventoryItemId,
        stockQtyToBaseQty(parseFloat(item?.currentStock || 0), item)
      );
    }
    if (!remainingOpenPoCreditByItem.has(line.inventoryItemId)) {
      remainingOpenPoCreditByItem.set(
        line.inventoryItemId,
        roundQty(openOrderBaseByItemId.get(line.inventoryItemId) || 0)
      );
    }

    const availableStockCredit = remainingStockCreditByItem.get(line.inventoryItemId) || 0;
    const availableOpenPoCredit = remainingOpenPoCreditByItem.get(line.inventoryItemId) || 0;

    const deductedStockBase = Math.min(excelBalanceBase, availableStockCredit);
    const afterStock = roundQty(excelBalanceBase - deductedStockBase);
    const deductedOpenPoBase = Math.min(afterStock, availableOpenPoCredit);
    const operationalBalanceBase = roundQty(Math.max(0, afterStock - deductedOpenPoBase));

    remainingStockCreditByItem.set(line.inventoryItemId, roundQty(availableStockCredit - deductedStockBase));
    remainingOpenPoCreditByItem.set(line.inventoryItemId, roundQty(availableOpenPoCredit - deductedOpenPoBase));

    const activeDemandBase = planningMode === 'OPERATIONAL' ? operationalBalanceBase : excelBalanceBase;

    const lineOffersRaw = !line.isSynthetic && offersByReqItemId.has(line.id)
      ? offersByReqItemId.get(line.id)
      : (offersByInvItemId.get(line.inventoryItemId) || []);

    const evaluatedOffers = lineOffersRaw.map((o) =>
      computeOfferMetrics(o, item, activeDemandBase, referenceDate)
    );

    const eligibleOffers = evaluatedOffers.filter((o) => o.eligible);

    const bestUnitBySupplier = new Map();
    const bestEffectiveBySupplier = new Map();

    for (const offer of eligibleOffers) {
      const currentUnitBest = bestUnitBySupplier.get(offer.supplierId);
      if (!currentUnitBest || sortByUnitBase(offer, currentUnitBest) < 0) {
        bestUnitBySupplier.set(offer.supplierId, offer);
      }

      const currentEffBest = bestEffectiveBySupplier.get(offer.supplierId);
      if (!currentEffBest || sortByEffectiveCost(offer, currentEffBest) < 0) {
        bestEffectiveBySupplier.set(offer.supplierId, offer);
      }
    }

    const rankedUnitBase = Array.from(bestUnitBySupplier.values()).sort(sortByUnitBase);
    const rankedEffective = Array.from(bestEffectiveBySupplier.values()).sort(sortByEffectiveCost);

    const v06Winner = rankedUnitBase[0] || null;
    const v06RunnerUp = rankedUnitBase[1] || null;
    const effectiveWinner = rankedEffective[0] || null;
    const effectiveRunnerUp = rankedEffective[1] || null;

    const manualSelected = evaluatedOffers.find((o) => o.isSelected && o.eligible) || null;
    const automaticChoice = rankingMode === 'EFFECTIVE_COST' ? effectiveWinner : v06Winner;
    const chosenOffer = manualSelected || automaticChoice || null;

    let savingsVsRunnerUpPct = null;
    if (rankingMode === 'EFFECTIVE_COST' && effectiveWinner && effectiveRunnerUp && effectiveRunnerUp.effectiveTotal > 0) {
      savingsVsRunnerUpPct = roundMoney(
        ((effectiveRunnerUp.effectiveTotal - effectiveWinner.effectiveTotal) / effectiveRunnerUp.effectiveTotal) * 100
      );
    } else if (v06Winner && v06RunnerUp && v06RunnerUp.unitBasePrice > 0) {
      savingsVsRunnerUpPct = roundMoney(
        ((v06RunnerUp.unitBasePrice - v06Winner.unitBasePrice) / v06RunnerUp.unitBasePrice) * 100
      );
    }

    const savingsVsRunnerUpStandardPack =
      v06Winner && v06RunnerUp && v06RunnerUp.standardPackEquivalent !== null && v06Winner.standardPackEquivalent !== null
        ? roundMoney(v06RunnerUp.standardPackEquivalent - v06Winner.standardPackEquivalent)
        : null;

    const catalogStatus = item?.catalogStatus || 'ACTIVE';
    const blockedByCatalog = BLOCKED_CATALOG_STATUSES.has(catalogStatus);
    const blockedByProvisional = Boolean(chosenOffer?.isProvisional);
    const quoteStatus = !chosenOffer || !chosenOffer.eligible
      ? 'NO_QUOTE'
      : chosenOffer.isProvisional
        ? 'PRICE_TO_CONFIRM'
        : 'QUOTED';

    const canAutoOrder = Boolean(
      chosenOffer &&
      chosenOffer.eligible &&
      activeDemandBase > 0 &&
      !isDraftItem &&
      !blockedByCatalog &&
      !blockedByProvisional
    );

    const lineTotal = chosenOffer ? chosenOffer.effectiveTotal : 0;

    return {
      id: line.id,
      isSynthetic: Boolean(line.isSynthetic),
      sector: line.sector || sectorFallback,
      priority: line.priority || round?.requisition?.priority || 'NORMAL',
      originTag: line.originTag || item?.originTag || null,
      notes: line.notes || '',
      inventoryItemId: line.inventoryItemId,
      sku: item?.sku || null,
      itemName: item?.name || 'Item',
      category: item?.category || 'Geral',
      family: item?.family || null,
      catalogStatus,
      isDraft: isDraftItem,
      quoteStatus,
      measureUnit: item?.measureUnit || 'UN',
      baseUnit: item?.baseUnit || 'un',
      packName: item?.packName || 'Embalagem',
      standardPackContent:
        item?.packContent !== null && item?.packContent !== undefined
          ? roundQty(parseFloat(item.packContent))
          : null,
      currentStock: roundQty(parseFloat(item?.currentStock || 0)),
      currentStockBase: stockQtyToBaseQty(parseFloat(item?.currentStock || 0), item),
      averageCost: roundMoney(parseFloat(item?.averageCost || 0)),
      requestedBaseQty,
      purchasedBaseQty,
      excelBalanceBase,
      deductedStockBase,
      deductedOpenPoBase,
      operationalBalanceBase,
      activeDemandBase,
      offersCount: evaluatedOffers.length,
      eligibleOffersCount: eligibleOffers.length,
      distinctSuppliersCount: bestEffectiveBySupplier.size,
      offers: evaluatedOffers.sort((a, b) => {
        if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
        if (a.eligible && b.eligible) {
          return rankingMode === 'EFFECTIVE_COST' ? sortByEffectiveCost(a, b) : sortByUnitBase(a, b);
        }
        return 0;
      }),
      v06Winner,
      v06RunnerUp,
      effectiveWinner,
      effectiveRunnerUp,
      chosenOffer,
      isManualDecision: Boolean(manualSelected),
      savingsVsRunnerUpPct,
      savingsVsRunnerUpStandardPack,
      lineTotal: roundMoney(lineTotal),
      hasCoverage: Boolean(chosenOffer && chosenOffer.eligible),
      blockedByCatalog,
      blockedByProvisional,
      canAutoOrder
    };
  });

  const supplierGroupMap = new Map();
  for (const line of evaluatedLines) {
    const key = line.chosenOffer ? line.chosenOffer.supplierId : '__UNCOVERED__';
    if (!supplierGroupMap.has(key)) {
      supplierGroupMap.set(key, {
        supplierId: line.chosenOffer ? line.chosenOffer.supplierId : null,
        supplierName: line.chosenOffer ? line.chosenOffer.supplierName : 'Sem Cotação Elegível',
        supplierBranch: line.chosenOffer?.supplierBranch || null,
        minOrderValue: line.chosenOffer?.minOrderValue ?? null,
        linesCount: 0,
        provisionalLinesCount: 0,
        blockedCatalogCount: 0,
        draftLinesCount: 0,
        merchandiseTotal: 0,
        effectiveTotal: 0,
        lines: []
      });
    }
    const group = supplierGroupMap.get(key);
    group.linesCount += 1;
    if (line.blockedByProvisional) group.provisionalLinesCount += 1;
    if (line.blockedByCatalog) group.blockedCatalogCount += 1;
    if (line.isDraft) group.draftLinesCount += 1;
    group.merchandiseTotal = roundMoney(group.merchandiseTotal + (line.chosenOffer?.merchandiseTotal || 0));
    group.effectiveTotal = roundMoney(group.effectiveTotal + line.lineTotal);
    group.lines.push(line);
  }

  const bySupplier = Array.from(supplierGroupMap.values())
    .map((g) => ({
      ...g,
      belowMinOrder: g.minOrderValue !== null && g.merchandiseTotal > 0 && g.merchandiseTotal < g.minOrderValue
    }))
    .sort((a, b) => {
      if (!a.supplierId) return 1;
      if (!b.supplierId) return -1;
      return b.effectiveTotal - a.effectiveTotal;
    });

  const sectorGroupMap = new Map();
  for (const line of evaluatedLines) {
    const secKey = line.sector || 'Geral';
    if (!sectorGroupMap.has(secKey)) {
      sectorGroupMap.set(secKey, {
        sector: secKey,
        linesCount: 0,
        coveredCount: 0,
        uncoveredCount: 0,
        provisionalCount: 0,
        total: 0,
        lines: []
      });
    }
    const group = sectorGroupMap.get(secKey);
    group.linesCount += 1;
    if (line.hasCoverage) group.coveredCount += 1;
    else group.uncoveredCount += 1;
    if (line.blockedByProvisional) group.provisionalCount += 1;
    group.total = roundMoney(group.total + line.lineTotal);
    group.lines.push(line);
  }

  const bySector = Array.from(sectorGroupMap.values()).sort((a, b) => b.total - a.total);

  const summary = {
    totalLines: evaluatedLines.length,
    coveredLines: evaluatedLines.filter((l) => l.hasCoverage && l.activeDemandBase > 0).length,
    uncoveredLines: evaluatedLines.filter((l) => !l.hasCoverage && l.activeDemandBase > 0).length,
    provisionalLines: evaluatedLines.filter((l) => l.blockedByProvisional && l.activeDemandBase > 0).length,
    draftLines: evaluatedLines.filter((l) => l.isDraft).length,
    blockedCatalogLines: evaluatedLines.filter((l) => l.blockedByCatalog).length,
    readyToOrderLines: evaluatedLines.filter((l) => l.canAutoOrder).length,
    estimatedTotal: roundMoney(evaluatedLines.reduce((sum, l) => sum + l.lineTotal, 0)),
    estimatedV06Savings: roundMoney(
      evaluatedLines.reduce((sum, l) => {
        if (rankingMode === 'EFFECTIVE_COST') {
          if (!l.effectiveWinner || !l.effectiveRunnerUp || l.activeDemandBase <= 0) return sum;
          return sum + Math.max(0, l.effectiveRunnerUp.effectiveTotal - l.effectiveWinner.effectiveTotal);
        }
        if (!l.v06Winner || !l.v06RunnerUp || l.activeDemandBase <= 0) return sum;
        const diffPerBase = Math.max(0, l.v06RunnerUp.unitBasePrice - l.v06Winner.unitBasePrice);
        return sum + diffPerBase * l.activeDemandBase;
      }, 0)
    )
  };

  return {
    planningMode,
    rankingMode,
    referenceDate: referenceDate.toISOString().split('T')[0],
    summary,
    lines: evaluatedLines,
    bySupplier,
    bySector
  };
}
