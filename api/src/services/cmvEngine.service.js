import {
  roundQty,
  roundMoney,
  normalizeBaseUnit,
  stockQtyToBaseQty,
  evaluateOfferEligibility
} from './procurementEngine.service.js';
import {
  getItemCostPerBaseUnit,
  evaluateRecipeVersion
} from './recipeEngine.service.js';

export function getSignedMovementDelta(movement) {
  const qty = roundQty(parseFloat(movement?.quantity || 0));
  if (qty <= 0) return 0;

  if (movement.kind === 'RECEIPT') return qty;
  if (movement.kind === 'CONSUMPTION' || movement.kind === 'LOSS' || movement.kind === 'REVERSAL') {
    return -qty;
  }
  if (movement.kind === 'ADJUSTMENT') {
    const reason = String(movement.reason || '');
    return reason.includes('(-)') ? -qty : qty;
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
  const recipeMapById = new Map(recipes.map((r) => [r.id, r]));

  const rows = recipes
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
  let weightBasis = 'Sem vendas no período';

  if (withSalesWeight.length > 0) {
    const weightedCostSum = withSalesWeight.reduce((sum, r) => sum + r.costs.recipe * r.soldQty30d, 0);
    const weightedRevSum = withSalesWeight.reduce((sum, r) => sum + r.salePrice * r.soldQty30d, 0);
    weightedCmvPct = weightedRevSum > 0 ? roundMoney((weightedCostSum / weightedRevSum) * 100) : null;
    weightBasis = 'Mix de vendas dos últimos 30 dias';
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

export function buildPeriodClosingReport({
  inventoryItems = [],
  movementsSinceStart = [],
  soldOrderItems = [],
  recipes = [],
  startDate,
  endDate
}) {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  const itemMap = new Map(inventoryItems.map((i) => [i.id, i]));
  const recipeMapById = new Map(recipes.map((r) => [r.id, r]));

  // Mapa de custo unitário teórico por Product (prioriza ficha ativa, depois ProductStockComponent)
  const recipeByProductId = new Map();
  for (const r of recipes) {
    if (r.productId && r.kind !== 'SUB_RECIPE' && !recipeByProductId.has(r.productId)) {
      recipeByProductId.set(r.productId, r);
    }
  }

  // Reconstroi saldos de abertura (startDate) e fechamento (endDate) a partir do currentStock atual
  const deltaAfterEndByItem = new Map();
  const deltaInPeriodByItem = new Map();

  let netPurchasesValue = 0;
  let receiptsValue = 0;
  let reversalsValue = 0;
  let lossesValue = 0;
  let adjustmentsNetValue = 0;
  let consumptionMovementsValue = 0;

  for (const mov of movementsSinceStart) {
    const movMs = new Date(mov.occurredAt).getTime();
    const signedDelta = getSignedMovementDelta(mov);
    const inv = itemMap.get(mov.inventoryItemId);
    const fallbackUnitCost = inv ? parseFloat(inv.averageCost || 0) : 0;
    const unitCost = mov.unitCost !== null && mov.unitCost !== undefined && Number(mov.unitCost) > 0
      ? Number(mov.unitCost)
      : fallbackUnitCost;

    if (movMs > endMs) {
      deltaAfterEndByItem.set(
        mov.inventoryItemId,
        roundQty((deltaAfterEndByItem.get(mov.inventoryItemId) || 0) + signedDelta)
      );
      continue;
    }

    if (movMs >= startMs && movMs <= endMs) {
      deltaInPeriodByItem.set(
        mov.inventoryItemId,
        roundQty((deltaInPeriodByItem.get(mov.inventoryItemId) || 0) + signedDelta)
      );

      const qtyAbs = Math.abs(signedDelta);
      const val = roundMoney(qtyAbs * unitCost);

      if (mov.kind === 'RECEIPT') {
        receiptsValue = roundMoney(receiptsValue + val);
        netPurchasesValue = roundMoney(netPurchasesValue + val);
      } else if (mov.kind === 'REVERSAL') {
        reversalsValue = roundMoney(reversalsValue + val);
        netPurchasesValue = roundMoney(netPurchasesValue - val);
      } else if (mov.kind === 'LOSS') {
        lossesValue = roundMoney(lossesValue + val);
      } else if (mov.kind === 'ADJUSTMENT') {
        adjustmentsNetValue = roundMoney(adjustmentsNetValue + signedDelta * unitCost);
      } else if (mov.kind === 'CONSUMPTION') {
        consumptionMovementsValue = roundMoney(consumptionMovementsValue + val);
      }
    }
  }

  let openingStockValue = 0;
  let closingStockValue = 0;

  for (const item of inventoryItems) {
    const current = roundQty(parseFloat(item.currentStock || 0));
    const avgCost = parseFloat(item.averageCost || 0);
    const deltaAfterEnd = deltaAfterEndByItem.get(item.id) || 0;
    const deltaInPeriod = deltaInPeriodByItem.get(item.id) || 0;

    const closingQty = Math.max(0, roundQty(current - deltaAfterEnd));
    const openingQty = Math.max(0, roundQty(closingQty - deltaInPeriod));

    closingStockValue = roundMoney(closingStockValue + closingQty * avgCost);
    openingStockValue = roundMoney(openingStockValue + openingQty * avgCost);
  }

  const measuredCmvBrl = roundMoney(openingStockValue + netPurchasesValue - closingStockValue);

  // Vendas reais do período + CMV Teórico Realizado
  let periodRevenueBrl = 0;
  let theoreticalCmvBrl = 0;
  let soldUnitsCount = 0;
  let unmappedSalesRevenueBrl = 0;
  const productBreakdownMap = new Map();

  for (const oi of soldOrderItems) {
    const qty = Number(oi.quantity || 0);
    const lineRevenue = roundMoney(parseFloat(oi.totalPrice || 0));
    if (qty <= 0) continue;

    periodRevenueBrl = roundMoney(periodRevenueBrl + lineRevenue);
    soldUnitsCount += qty;

    let unitCost = null;
    let costSource = 'UNMAPPED';

    const linkedRecipe = recipeByProductId.get(oi.productId);
    if (linkedRecipe) {
      const ver = linkedRecipe.versions?.find((v) => v.isCurrent) || linkedRecipe.versions?.[0];
      const ev = evaluateRecipeVersion(linkedRecipe, ver, { recipeMapById });
      if (!ev.hasUnpricedComponents && ev.costPerYield > 0) {
        unitCost = ev.costPerYield;
        costSource = `Ficha v${ver?.versionNumber || 1}`;
      }
    }

    if (unitCost === null && oi.product?.productStockComponentRecords?.length > 0) {
      let compSum = 0;
      let valid = true;
      for (const comp of oi.product.productStockComponentRecords) {
        const inv = comp.inventoryItem;
        const avg = parseFloat(inv?.averageCost || 0);
        if (!(avg > 0)) valid = false;
        compSum += parseFloat(comp.quantity || 0) * avg;
      }
      if (valid && compSum > 0) {
        unitCost = roundMoney(compSum);
        costSource = 'Composição PDV';
      }
    }

    const lineTheoreticalCost = unitCost !== null ? roundMoney(unitCost * qty) : 0;
    if (unitCost === null) {
      unmappedSalesRevenueBrl = roundMoney(unmappedSalesRevenueBrl + lineRevenue);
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

  const grossVarianceBrl = roundMoney(measuredCmvBrl - theoreticalCmvBrl);
  const unexplainedVarianceBrl = roundMoney(
    measuredCmvBrl - theoreticalCmvBrl - lossesValue + adjustmentsNetValue
  );

  return {
    period: {
      startDate: startDate.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
      valuationPolicy: 'Estoque valorizado a Custo Médio Móvel atual; compras líquidas pelo custo unitário de entrada em NF.'
    },
    inventoryCmv: {
      openingStockValue,
      receiptsValue,
      reversalsValue,
      netPurchasesValue,
      closingStockValue,
      measuredCmvBrl,
      measuredCmvPct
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
      consumptionMovementsValue,
      grossVarianceBrl,
      unexplainedVarianceBrl
    },
    productSales: productSales.slice(0, 40)
  };
}
