import {
  roundQty,
  roundMoney,
  stockQtyToBaseQty,
  evaluateOfferEligibility
} from './procurementEngine.service.js';
import {
  getItemCostPerBaseUnit,
  evaluateRecipeVersion
} from './recipeEngine.service.js';

const EPSILON = 0.0001;

function isNegativeAdjustmentReason(reason) {
  const clean = String(reason || '').toLowerCase();
  return (
    clean.includes('(-)') ||
    clean.includes('falta') ||
    clean.includes('redução') ||
    clean.includes('reducao') ||
    clean.includes('negativ') ||
    clean.includes('baixa')
  );
}

export function getSignedMovementDelta(movement) {
  const qty = roundQty(parseFloat(movement?.quantity || 0));
  if (qty <= 0) return 0;

  if (movement.kind === 'RECEIPT' || movement.kind === 'PRODUCTION_IN') return qty;
  if (
    movement.kind === 'CONSUMPTION' ||
    movement.kind === 'PRODUCTION_OUT' ||
    movement.kind === 'LOSS' ||
    movement.kind === 'REVERSAL'
  ) {
    return -qty;
  }
  if (movement.kind === 'ADJUSTMENT') {
    return isNegativeAdjustmentReason(movement.reason) ? -qty : qty;
  }
  return 0;
}

export function buildLatestQuotedBaseCostMap(offers = [], referenceDate = new Date()) {
  const map = new Map();

  for (const offer of offers) {
    if (!offer?.inventoryItem) continue;
    const check = evaluateOfferEligibility(offer, offer.inventoryItem, referenceDate);
    if (!check.eligible) continue;

    const content = Number(offer.offeredPackContent || 0);
    const price = Number(offer.packPrice || 0);
    if (!(content > 0) || !(price > 0)) continue;

    const unitBaseCost = roundQty(price / content);
    const existing = map.get(offer.inventoryItemId);
    const offerTime = offer.createdAt ? new Date(offer.createdAt).getTime() : 0;

    if (!existing || offerTime > existing.createdAtMs || (offerTime === existing.createdAtMs && unitBaseCost < existing.unitBaseCost)) {
      map.set(offer.inventoryItemId, {
        unitBaseCost,
        supplierName: offer.supplier?.name || 'Fornecedor',
        packPrice: roundMoney(price),
        offeredPackContent: roundQty(content),
        baseUnit: offer.baseUnit,
        isProvisional: check.isProvisional,
        createdAtMs: offerTime
      });
    }
  }

  return map;
}

export function buildLatestContractedBaseCostMap(poItems = []) {
  const map = new Map();

  for (const line of poItems) {
    if (!line?.inventoryItem) continue;
    const poStatus = line.purchaseOrder?.status;
    if (poStatus === 'CANCELLED') continue;

    let unitBaseCost = null;
    if (line.packPrice && line.packContent && Number(line.packPrice) > 0 && Number(line.packContent) > 0) {
      unitBaseCost = roundQty(Number(line.packPrice) / Number(line.packContent));
    } else if (line.unitCost && Number(line.unitCost) > 0) {
      const basePerStockUnit = stockQtyToBaseQty(1, line.inventoryItem);
      unitBaseCost = basePerStockUnit > 0 ? roundQty(Number(line.unitCost) / basePerStockUnit) : roundQty(Number(line.unitCost));
    }

    if (!(unitBaseCost > 0)) continue;

    const poTime = line.purchaseOrder?.createdAt ? new Date(line.purchaseOrder.createdAt).getTime() : 0;
    const existing = map.get(line.inventoryItemId);

    if (!existing || poTime > existing.createdAtMs) {
      map.set(line.inventoryItemId, {
        unitBaseCost,
        supplierName: line.purchaseOrder?.supplier?.name || 'Fornecedor',
        purchaseOrderId: line.purchaseOrderId,
        createdAtMs: poTime
      });
    }
  }

  return map;
}

function resolveRecipeFourCosts(recipe, version, {
  recipeMapById,
  quotedCostMap,
  contractedCostMap,
  visited = new Set()
}) {
  const baseEval = evaluateRecipeVersion(recipe, version, { recipeMapById, visitedIds: visited });
  if (!version) {
    return {
      baseEval,
      recipeCostPerYield: null,
      quotedCostPerYield: null,
      contractedCostPerYield: null,
      physicalCostPerYield: null,
      quotedCoveragePct: 0,
      contractedCoveragePct: 0,
      physicalComplete: false,
      componentBreakdown: []
    };
  }

  const nextVisited = new Set(visited);
  nextVisited.add(recipe.id);

  const yieldQty = Math.max(0.0001, parseFloat(version.yieldQty || 1));
  let quotedTotal = 0;
  let contractedTotal = 0;
  let physicalTotal = 0;

  let totalTracked = 0;
  let quotedMatched = 0;
  let contractedMatched = 0;
  let physicalMissing = 0;

  const componentBreakdown = (baseEval.components || []).map((comp) => {
    const qty = comp.quantity || 0;
    const recipeUnitCost = comp.unitBaseCost;
    const recipeLineCost = comp.lineCost || 0;

    let quotedUnit = null;
    let contractedUnit = null;
    let physicalUnit = null;
    let quotedSource = null;
    let contractedSource = null;

    if (comp.inventoryItemId) {
      totalTracked += 1;
      const rawComp = (version.components || []).find((c) => c.id === comp.id);
      const inv = rawComp?.inventoryItem || null;

      const q = quotedCostMap.get(comp.inventoryItemId);
      if (q && q.unitBaseCost > 0) {
        quotedUnit = q.unitBaseCost;
        quotedSource = q.supplierName;
        quotedMatched += 1;
      }

      const ct = contractedCostMap.get(comp.inventoryItemId);
      if (ct && ct.unitBaseCost > 0) {
        contractedUnit = ct.unitBaseCost;
        contractedSource = ct.supplierName;
        contractedMatched += 1;
      }

      const phys = inv ? getItemCostPerBaseUnit(inv) : null;
      if (phys !== null && phys > 0) {
        physicalUnit = phys;
      } else if (qty > 0) {
        physicalMissing += 1;
      }
    } else if (comp.subRecipeId && !nextVisited.has(comp.subRecipeId)) {
      const subRecipe = recipeMapById.get(comp.subRecipeId);
      const subVersion = subRecipe?.versions?.find((v) => v.isCurrent) || subRecipe?.versions?.[0];
      if (subRecipe && subVersion) {
        const subFour = resolveRecipeFourCosts(subRecipe, subVersion, {
          recipeMapById,
          quotedCostMap,
          contractedCostMap,
          visited: nextVisited
        });
        quotedUnit = subFour.quotedCostPerYield;
        contractedUnit = subFour.contractedCostPerYield;
        physicalUnit = subFour.physicalCostPerYield;
      }
    }

    const effectiveQuotedUnit = quotedUnit ?? recipeUnitCost ?? 0;
    const effectiveContractedUnit = contractedUnit ?? recipeUnitCost ?? 0;
    const effectivePhysicalUnit = physicalUnit ?? 0;

    const quotedLineCost = roundMoney(qty * effectiveQuotedUnit);
    const contractedLineCost = roundMoney(qty * effectiveContractedUnit);
    const physicalLineCost = roundMoney(qty * effectivePhysicalUnit);

    quotedTotal = roundMoney(quotedTotal + quotedLineCost);
    contractedTotal = roundMoney(contractedTotal + contractedLineCost);
    physicalTotal = roundMoney(physicalTotal + physicalLineCost);

    return {
      id: comp.id,
      inventoryItemId: comp.inventoryItemId,
      itemName: comp.itemName,
      sku: comp.sku,
      stage: comp.stage,
      quantity: qty,
      baseUnit: comp.baseUnit,
      recipeLineCost,
      quotedLineCost,
      contractedLineCost,
      physicalLineCost,
      hasQuote: quotedUnit !== null,
      hasContracted: contractedUnit !== null,
      hasPhysical: physicalUnit !== null,
      quotedSource,
      contractedSource
    };
  });

  const recipeCostPerYield = !baseEval.hasUnpricedComponents && baseEval.costPerYield > 0
    ? baseEval.costPerYield
    : null;
  const quotedCostPerYield = quotedMatched > 0 && quotedTotal > 0 ? roundMoney(quotedTotal / yieldQty) : null;
  const contractedCostPerYield = contractedMatched > 0 && contractedTotal > 0 ? roundMoney(contractedTotal / yieldQty) : null;
  const physicalCostPerYield = physicalMissing === 0 && physicalTotal > 0 ? roundMoney(physicalTotal / yieldQty) : null;

  return {
    baseEval,
    recipeCostPerYield,
    quotedCostPerYield,
    contractedCostPerYield,
    physicalCostPerYield,
    quotedCoveragePct: totalTracked > 0 ? roundMoney((quotedMatched / totalTracked) * 100) : 0,
    contractedCoveragePct: totalTracked > 0 ? roundMoney((contractedMatched / totalTracked) * 100) : 0,
    physicalComplete: physicalMissing === 0 && totalTracked > 0,
    componentBreakdown
  };
}

export function buildCmvEngineeringRows({
  recipes = [],
  quotedCostMap = new Map(),
  contractedCostMap = new Map(),
  salesByProductId = new Map()
}) {
  const activeFinalRecipes = recipes.filter((r) => !r.isDraft);
  const recipeMapById = new Map(activeFinalRecipes.map((r) => [r.id, r]));

  const rows = activeFinalRecipes
    .filter((r) => r.kind !== 'SUB_RECIPE')
    .map((recipe) => {
      const version = recipe.versions?.find((v) => v.isCurrent) || recipe.versions?.[0] || null;
      const four = resolveRecipeFourCosts(recipe, version, {
        recipeMapById,
        quotedCostMap,
        contractedCostMap
      });

      const salePrice = recipe.product?.price ? roundMoney(parseFloat(recipe.product.price)) : null;
      const targetCmvPct = Number(version?.targetCmvPct || 25);
      const salesStats = recipe.productId ? salesByProductId.get(recipe.productId) : null;
      const soldQty30d = salesStats?.qty || 0;
      const revenue30d = salesStats?.revenue || 0;

      const calcCmv = (cost) =>
        cost !== null && cost > 0 && salePrice && salePrice > 0
          ? roundMoney((cost / salePrice) * 100)
          : null;

      const recipeCmvPct = calcCmv(four.recipeCostPerYield);
      const quotedCmvPct = calcCmv(four.quotedCostPerYield);
      const contractedCmvPct = calcCmv(four.contractedCostPerYield);
      const physicalCmvPct = calcCmv(four.physicalCostPerYield);

      const suggestedPrice =
        four.recipeCostPerYield !== null && targetCmvPct > 0
          ? roundMoney(four.recipeCostPerYield / (targetCmvPct / 100))
          : null;

      const grossMarginBrl =
        four.recipeCostPerYield !== null && salePrice && salePrice > 0
          ? roundMoney(salePrice - four.recipeCostPerYield)
          : null;

      const deltaVsQuoted =
        four.recipeCostPerYield !== null && four.quotedCostPerYield !== null
          ? roundMoney(four.quotedCostPerYield - four.recipeCostPerYield)
          : null;

      return {
        recipeId: recipe.id,
        versionId: version?.id || null,
        versionNumber: version?.versionNumber || 1,
        isFrozen: Boolean(version?.isFrozen),
        name: recipe.name,
        variantName: recipe.variantName || '',
        category: recipe.category || recipe.product?.category?.name || 'Geral',
        productId: recipe.productId || null,
        productName: recipe.product?.name || null,
        yieldUnit: version?.yieldUnit || 'dose',
        targetCmvPct,
        salePrice,
        suggestedPrice,
        grossMarginBrl,
        hasUnpricedComponents: four.baseEval.hasUnpricedComponents,
        costs: {
          recipe: four.recipeCostPerYield,
          quoted: four.quotedCostPerYield,
          contracted: four.contractedCostPerYield,
          physicalAvg: four.physicalCostPerYield
        },
        cmvPct: {
          recipe: recipeCmvPct,
          quoted: quotedCmvPct,
          contracted: contractedCmvPct,
          physicalAvg: physicalCmvPct
        },
        quotedCoveragePct: four.quotedCoveragePct,
        contractedCoveragePct: four.contractedCoveragePct,
        physicalComplete: four.physicalComplete,
        deltaVsQuoted,
        soldQty30d,
        revenue30d: roundMoney(revenue30d),
        components: four.componentBreakdown
      };
    });

  const validForSimple = rows.filter((r) => r.cmvPct.recipe !== null);
  const simpleAvgCmvPct =
    validForSimple.length > 0
      ? roundMoney(validForSimple.reduce((sum, r) => sum + r.cmvPct.recipe, 0) / validForSimple.length)
      : null;

  const withSalesWeight = validForSimple.filter((r) => r.soldQty30d > 0 && r.salePrice > 0);
  let weightedCmvPct = null;
  let weightBasis = 'Sem vendas realizadas no período';

  if (withSalesWeight.length > 0) {
    const weightedCostSum = withSalesWeight.reduce((sum, r) => sum + r.costs.recipe * r.soldQty30d, 0);
    const weightedRevSum = withSalesWeight.reduce((sum, r) => sum + r.salePrice * r.soldQty30d, 0);
    weightedCmvPct = weightedRevSum > 0 ? roundMoney((weightedCostSum / weightedRevSum) * 100) : null;
    weightBasis = 'Mix de vendas liquidadas (últimos 30 dias)';
  } else if (validForSimple.length > 0) {
    const totalCost = validForSimple.reduce((sum, r) => sum + r.costs.recipe, 0);
    const totalPrice = validForSimple.reduce((sum, r) => sum + r.salePrice, 0);
    weightedCmvPct = totalPrice > 0 ? roundMoney((totalCost / totalPrice) * 100) : null;
    weightBasis = 'Ponderação uniforme (1 dose por ficha ativa)';
  }

  return {
    rows,
    projectedSummary: {
      recipesEvaluated: rows.length,
      validForCmvCount: validForSimple.length,
      pendingCostOrPriceCount: rows.length - validForSimple.length,
      simpleAvgCmvPct,
      weightedCmvPct,
      weightBasis
    }
  };
}

function computeHistoricalAvgAtCutoff(itemMovements, cutoffMs, legacyBaseQty, fallbackAvg) {
  let runningQty = legacyBaseQty;
  let runningAvg = legacyBaseQty > EPSILON ? fallbackAvg : 0;
  let lastPositiveCost = runningAvg;

  for (const mov of itemMovements) {
    const movMs = new Date(mov.occurredAt).getTime();
    if (movMs > cutoffMs) break;

    const receipt = mov.receiptItem?.receipt || null;
    const isReversedByCutoff = Boolean(
      receipt &&
      receipt.status === 'REVERSED' &&
      (!receipt.reversedAt || new Date(receipt.reversedAt).getTime() <= cutoffMs)
    );

    if (isReversedByCutoff) continue;

    const qty = roundQty(parseFloat(mov.quantity || 0));
    if (qty <= 0) continue;

    const unitCost =
      mov.unitCost !== null && mov.unitCost !== undefined && Number(mov.unitCost) > 0
        ? roundQty(parseFloat(mov.unitCost))
        : 0;

    const isPositiveInbound =
      mov.kind === 'RECEIPT' ||
      mov.kind === 'PRODUCTION_IN' ||
      (mov.kind === 'ADJUSTMENT' && !isNegativeAdjustmentReason(mov.reason));

    if (isPositiveInbound) {
      if (unitCost > 0) {
        lastPositiveCost = unitCost;
        if (runningQty > EPSILON && runningAvg > 0) {
          runningAvg = roundQty(((runningQty * runningAvg) + (qty * unitCost)) / (runningQty + qty));
        } else {
          runningAvg = unitCost;
        }
      }
      runningQty = roundQty(runningQty + qty);
    } else {
      runningQty = roundQty(Math.max(0, runningQty - qty));
    }
  }

  if (runningAvg > 0) return runningAvg;
  if (lastPositiveCost > 0) return lastPositiveCost;
  return fallbackAvg;
}

function replayItemHistoricalValuation(item, itemMovements, { startMs, endMs, operationalCurrentStock }) {
  const fallbackAvg = roundQty(parseFloat(item.averageCost || 0));

  let totalLedgerDelta = 0;
  let deltaAfterEnd = 0;
  let deltaInPeriod = 0;

  for (const mov of itemMovements) {
    const signedDelta = getSignedMovementDelta(mov);
    const movMs = new Date(mov.occurredAt).getTime();
    totalLedgerDelta = roundQty(totalLedgerDelta + signedDelta);
    if (movMs > endMs) {
      deltaAfterEnd = roundQty(deltaAfterEnd + signedDelta);
    } else if (movMs >= startMs && movMs <= endMs) {
      deltaInPeriod = roundQty(deltaInPeriod + signedDelta);
    }
  }

  const closingQty = Math.max(0, roundQty(operationalCurrentStock - deltaAfterEnd));
  const openingQty = Math.max(0, roundQty(closingQty - deltaInPeriod));
  const legacyBaseQty = roundQty(Math.max(0, operationalCurrentStock - totalLedgerDelta));

  const openingAvgCost = openingQty > EPSILON
    ? computeHistoricalAvgAtCutoff(itemMovements, startMs - 1, legacyBaseQty, fallbackAvg)
    : 0;

  const closingAvgCost = closingQty > EPSILON
    ? computeHistoricalAvgAtCutoff(itemMovements, endMs, legacyBaseQty, fallbackAvg)
    : 0;

  const periodReferenceAvgCost = closingAvgCost > 0
    ? closingAvgCost
    : (openingAvgCost > 0 ? openingAvgCost : fallbackAvg);

  return {
    openingQty,
    closingQty,
    openingAvgCost,
    closingAvgCost: periodReferenceAvgCost,
    openingValue: roundMoney(openingQty * openingAvgCost),
    closingValue: roundMoney(closingQty * closingAvgCost)
  };
}

export function buildPeriodClosingReport({
  inventoryItems = [],
  allMovements = [],
  soldOrderItems = [],
  recipes = [],
  startDate,
  endDate,
  startDateLabel = null,
  endDateLabel = null,
  timeZone = 'America/Sao_Paulo',
  openTabsExcluded = { count: 0, revenueBrl: 0 }
}) {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const itemMap = new Map(inventoryItems.map((i) => [i.id, i]));
  const activeFinalRecipes = recipes.filter((r) => !r.isDraft);
  const recipeMapById = new Map(activeFinalRecipes.map((r) => [r.id, r]));

  const recipeByProductId = new Map();
  for (const r of activeFinalRecipes) {
    if (r.productId && r.kind !== 'SUB_RECIPE' && !recipeByProductId.has(r.productId)) {
      recipeByProductId.set(r.productId, r);
    }
  }

  const testNetDeltaByItemId = new Map();
  const movementsByItemId = new Map();

  for (const mov of allMovements) {
    if (mov.orderItem?.order?.checkIn?.isTest) {
      const signedDelta = getSignedMovementDelta(mov);
      testNetDeltaByItemId.set(
        mov.inventoryItemId,
        roundQty((testNetDeltaByItemId.get(mov.inventoryItemId) || 0) + signedDelta)
      );
      continue;
    }

    if (!movementsByItemId.has(mov.inventoryItemId)) {
      movementsByItemId.set(mov.inventoryItemId, []);
    }
    movementsByItemId.get(mov.inventoryItemId).push(mov);
  }

  let openingStockValue = 0;
  let closingStockValue = 0;
  const historicalClosingAvgByItemId = new Map();

  for (const item of inventoryItems) {
    const itemMovs = movementsByItemId.get(item.id) || [];
    const testNetDelta = testNetDeltaByItemId.get(item.id) || 0;
    const operationalCurrentStock = roundQty(
      Math.max(0, parseFloat(item.currentStock || 0) - testNetDelta)
    );

    const val = replayItemHistoricalValuation(item, itemMovs, {
      startMs,
      endMs,
      operationalCurrentStock
    });
    openingStockValue = roundMoney(openingStockValue + val.openingValue);
    closingStockValue = roundMoney(closingStockValue + val.closingValue);
    historicalClosingAvgByItemId.set(item.id, val.closingAvgCost);
  }

  let externalReceiptsValue = 0;
  let externalReversalsValue = 0;
  let netExternalPurchasesValue = 0;
  let productionInValue = 0;
  let productionOutValue = 0;
  let lossesValue = 0;
  let adjustmentsNetValue = 0;
  let consumptionMovementsValue = 0;

  for (const mov of allMovements) {
    if (mov.orderItem?.order?.checkIn?.isTest) continue;

    const movMs = new Date(mov.occurredAt).getTime();
    if (movMs < startMs || movMs > endMs) continue;

    const signedDelta = getSignedMovementDelta(mov);
    const inv = itemMap.get(mov.inventoryItemId);
    const historicalCost = historicalClosingAvgByItemId.get(mov.inventoryItemId) || 0;
    const fallbackUnitCost = historicalCost > 0 ? historicalCost : (inv ? parseFloat(inv.averageCost || 0) : 0);
    const unitCost =
      mov.unitCost !== null && mov.unitCost !== undefined && Number(mov.unitCost) > 0
        ? Number(mov.unitCost)
        : fallbackUnitCost;

    const qtyAbs = Math.abs(signedDelta);
    const val = roundMoney(qtyAbs * unitCost);

    const isLegacyProductionIn = mov.kind === 'RECEIPT' && Boolean(mov.productionBatchId);
    const isLegacyProductionOut = mov.kind === 'CONSUMPTION' && Boolean(mov.productionBatchId);

    if (mov.kind === 'PRODUCTION_IN' || isLegacyProductionIn) {
      productionInValue = roundMoney(productionInValue + val);
    } else if (mov.kind === 'PRODUCTION_OUT' || isLegacyProductionOut) {
      productionOutValue = roundMoney(productionOutValue + val);
    } else if (mov.kind === 'RECEIPT') {
      externalReceiptsValue = roundMoney(externalReceiptsValue + val);
      netExternalPurchasesValue = roundMoney(netExternalPurchasesValue + val);
    } else if (mov.kind === 'REVERSAL') {
      externalReversalsValue = roundMoney(externalReversalsValue + val);
      netExternalPurchasesValue = roundMoney(netExternalPurchasesValue - val);
    } else if (mov.kind === 'LOSS') {
      lossesValue = roundMoney(lossesValue + val);
    } else if (mov.kind === 'ADJUSTMENT') {
      adjustmentsNetValue = roundMoney(adjustmentsNetValue + signedDelta * unitCost);
    } else if (mov.kind === 'CONSUMPTION') {
      consumptionMovementsValue = roundMoney(consumptionMovementsValue + val);
    }
  }

  const measuredCmvBrl = roundMoney(openingStockValue + netExternalPurchasesValue - closingStockValue);

  let periodRevenueBrl = 0;
  let theoreticalCmvBrl = 0;
  let soldUnitsCount = 0;
  let unmappedSalesRevenueBrl = 0;
  let frozenSnapshotLinesCount = 0;
  const productBreakdownMap = new Map();

  for (const oi of soldOrderItems) {
    const qty = Number(oi.quantity || 0);
    const lineRevenue = roundMoney(parseFloat(oi.totalPrice || 0));
    if (qty <= 0) continue;

    periodRevenueBrl = roundMoney(periodRevenueBrl + lineRevenue);
    soldUnitsCount += qty;

    let lineTheoreticalCost = null;
    let costSource = 'Sem ficha';

    if (oi.totalCostSnapshot !== null && oi.totalCostSnapshot !== undefined) {
      lineTheoreticalCost = roundMoney(parseFloat(oi.totalCostSnapshot));
      frozenSnapshotLinesCount += 1;
      costSource = oi.recipeVersionSnapshot?.versionNumber
        ? `Snapshot Ficha v${oi.recipeVersionSnapshot.versionNumber}`
        : (oi.costSourceSnapshot === 'RECIPE_VERSION' ? 'Snapshot Ficha' : 'Snapshot Baixa');
    } else if (oi.unitCostSnapshot !== null && oi.unitCostSnapshot !== undefined) {
      lineTheoreticalCost = roundMoney(parseFloat(oi.unitCostSnapshot) * qty);
      frozenSnapshotLinesCount += 1;
      costSource = 'Snapshot Baixa';
    } else if (Array.isArray(oi.stockMovementRecords) && oi.stockMovementRecords.length > 0) {
      const consumptionMovs = oi.stockMovementRecords.filter((m) => m.kind === 'CONSUMPTION');
      if (consumptionMovs.length > 0) {
        let movCostSum = 0;
        let hasValidCost = true;
        for (const m of consumptionMovs) {
          const mUnitCost = m.unitCost !== null && m.unitCost !== undefined && Number(m.unitCost) > 0
            ? Number(m.unitCost)
            : (historicalClosingAvgByItemId.get(m.inventoryItemId) || 0);
          if (!(mUnitCost > 0)) hasValidCost = false;
          movCostSum += roundQty(parseFloat(m.quantity || 0)) * mUnitCost;
        }
        if (hasValidCost && movCostSum > 0) {
          lineTheoreticalCost = roundMoney(movCostSum);
          costSource = 'Baixa Histórica';
        }
      }
    }

    if (lineTheoreticalCost === null) {
      const linkedRecipe = recipeByProductId.get(oi.productId);
      if (linkedRecipe) {
        const ver = linkedRecipe.versions?.find((v) => v.isCurrent) || linkedRecipe.versions?.[0];
        const ev = evaluateRecipeVersion(linkedRecipe, ver, { recipeMapById });
        if (!ev.hasUnpricedComponents && ev.costPerYield > 0) {
          lineTheoreticalCost = roundMoney(ev.costPerYield * qty);
          costSource = `Ficha v${ver?.versionNumber || 1} (legado)`;
        }
      }
    }

    if (lineTheoreticalCost === null && oi.product?.productStockComponentRecords?.length > 0) {
      let compSum = 0;
      let valid = true;
      for (const comp of oi.product.productStockComponentRecords) {
        const histAvg = historicalClosingAvgByItemId.get(comp.inventoryItemId) || 0;
        const avg = histAvg > 0 ? histAvg : parseFloat(comp.inventoryItem?.averageCost || 0);
        if (!(avg > 0)) valid = false;
        compSum += parseFloat(comp.quantity || 0) * avg;
      }
      if (valid && compSum > 0) {
        lineTheoreticalCost = roundMoney(compSum * qty);
        costSource = 'Composição PDV (legado)';
      }
    }

    if (lineTheoreticalCost === null) {
      unmappedSalesRevenueBrl = roundMoney(unmappedSalesRevenueBrl + lineRevenue);
      lineTheoreticalCost = 0;
    } else {
      theoreticalCmvBrl = roundMoney(theoreticalCmvBrl + lineTheoreticalCost);
    }

    const pKey = oi.productId;
    const prev = productBreakdownMap.get(pKey) || {
      productId: oi.productId,
      productName: oi.product?.name || oi.labelSnapshot || 'Produto',
      category: oi.product?.category?.name || 'Geral',
      qtySold: 0,
      revenue: 0,
      theoreticalCost: 0,
      costSource
    };
    prev.qtySold += qty;
    prev.revenue = roundMoney(prev.revenue + lineRevenue);
    prev.theoreticalCost = roundMoney(prev.theoreticalCost + lineTheoreticalCost);
    if (prev.costSource === 'Sem ficha' && costSource !== 'Sem ficha') {
      prev.costSource = costSource;
    }
    productBreakdownMap.set(pKey, prev);
  }

  const productSales = Array.from(productBreakdownMap.values())
    .map((row) => ({
      ...row,
      theoreticalCmvPct: row.revenue > 0 && row.theoreticalCost > 0
        ? roundMoney((row.theoreticalCost / row.revenue) * 100)
        : null,
      grossMarginBrl: row.theoreticalCost > 0 ? roundMoney(row.revenue - row.theoreticalCost) : null
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const theoreticalCmvPct = periodRevenueBrl > 0 && theoreticalCmvBrl > 0
    ? roundMoney((theoreticalCmvBrl / periodRevenueBrl) * 100)
    : null;
  const measuredCmvPct = periodRevenueBrl > 0
    ? roundMoney((measuredCmvBrl / periodRevenueBrl) * 100)
    : null;

  const productionNetVarianceBrl = roundMoney(productionInValue - productionOutValue);
  const grossVarianceBrl = roundMoney(measuredCmvBrl - theoreticalCmvBrl);
  const unexplainedVarianceBrl = roundMoney(
    measuredCmvBrl - theoreticalCmvBrl - lossesValue + adjustmentsNetValue + productionNetVarianceBrl
  );

  return {
    period: {
      startDate: startDateLabel || startDate.toISOString().split('T')[0],
      endDate: endDateLabel || endDate.toISOString().split('T')[0],
      timeZone,
      valuationPolicy: `Competência pelo checkout liquidante (${timeZone}); snapshots congelados na baixa + custo médio histórico da data; produção interna separada de compras externas; sem rascunhos/testes.`,
      frozenSnapshotLinesCount,
      openTabsExcludedCount: openTabsExcluded.count || 0,
      openTabsExcludedRevenueBrl: roundMoney(openTabsExcluded.revenueBrl || 0)
    },
    inventoryCmv: {
      openingStockValue,
      receiptsValue: externalReceiptsValue,
      reversalsValue: externalReversalsValue,
      netPurchasesValue: netExternalPurchasesValue,
      closingStockValue,
      measuredCmvBrl,
      measuredCmvPct
    },
    internalProduction: {
      productionInValue,
      productionOutValue,
      productionNetVarianceBrl
    },
    theoreticalCmv: {
      periodRevenueBrl,
      soldUnitsCount,
      theoreticalCmvBrl,
      theoreticalCmvPct,
      unmappedSalesRevenueBrl,
      mappedRevenuePct: periodRevenueBrl > 0
        ? roundMoney(((periodRevenueBrl - unmappedSalesRevenueBrl) / periodRevenueBrl) * 100)
        : 0
    },
    reconciliationBridge: {
      theoreticalCmvBrl,
      lossesValue,
      adjustmentsNetValue,
      productionNetVarianceBrl,
      consumptionMovementsValue,
      grossVarianceBrl,
      unexplainedVarianceBrl
    },
    productSales: productSales.slice(0, 40)
  };
}
