import {
  roundQty,
  roundMoney,
  normalizeBaseUnit,
  stockQtyToBaseQty
} from './procurementEngine.service.js';

/**
 * Converte o custo médio do item de estoque (armazenado por measureUnit)
 * em custo por 1 unidade-base (1 ml, 1 g ou 1 un).
 */
export function getItemCostPerBaseUnit(item) {
  if (!item) return null;
  const avgCost = Number(item.averageCost || 0);
  if (!(avgCost > 0)) return 0;

  const basePerStockUnit = stockQtyToBaseQty(1, item);
  if (!(basePerStockUnit > 0)) return avgCost;
  return roundQty(avgCost / basePerStockUnit);
}

/**
 * Avalia uma ficha técnica completa:
 * - Volume líquido (soma apenas componentes líquidos com countsInVolume = true e baseUnit = 'ml')
 * - Diluição estimada e volume líquido final
 * - ABV estimado = soma(ml de álcool puro) / volume líquido final
 * - Custo total da ficha e por dose/rendimento (nunca mascara pendência de custo como 0%)
 * - Preço sugerido, CMV/dose % e margem bruta em R$
 */
export function evaluateRecipeVersion(recipe, version, options = {}) {
  const { recipeMapById = new Map(), visitedIds = new Set() } = options;

  if (!version) {
    return {
      liquidVolumeMl: 0,
      dilutionMl: 0,
      finalVolumeMl: 0,
      pureAlcoholMl: 0,
      estimatedAbvPct: 0,
      totalCost: 0,
      costPerYield: 0,
      hasUnpricedComponents: true,
      suggestedPrice: null,
      salePrice: recipe?.product?.price ? roundMoney(parseFloat(recipe.product.price)) : null,
      cmvPct: null,
      grossMarginBrl: null,
      components: []
    };
  }

  const nextVisited = new Set(visitedIds);
  if (recipe?.id) nextVisited.add(recipe.id);

  let liquidVolumeMl = 0;
  let pureAlcoholMl = 0;
  let totalCost = 0;
  let hasUnpricedComponents = false;

  const evaluatedComponents = (version.components || []).map((comp) => {
    const qty = roundQty(parseFloat(comp.quantity || 0));
    const baseUnit = normalizeBaseUnit(comp.baseUnit) || 'un';
    const countsInVolume = Boolean(comp.countsInVolume) && baseUnit === 'ml';

    let resolvedUnitCost = null;
    let costSource = 'UNPRICED';

    if (comp.manualUnitCost !== null && comp.manualUnitCost !== undefined && Number(comp.manualUnitCost) > 0) {
      resolvedUnitCost = Number(comp.manualUnitCost);
      costSource = 'MANUAL';
    } else if (comp.inventoryItem) {
      const fromItem = getItemCostPerBaseUnit(comp.inventoryItem);
      if (fromItem !== null && fromItem > 0) {
        resolvedUnitCost = fromItem;
        costSource = 'INVENTORY_AVG';
      }
    }

    // Fallback para sub-receita quando o item preparado ainda não tem custo médio físico
    if ((resolvedUnitCost === null || resolvedUnitCost <= 0) && comp.subRecipeId && !nextVisited.has(comp.subRecipeId)) {
      const subRecipe = recipeMapById.get(comp.subRecipeId);
      const subVersion = subRecipe?.versions?.find((v) => v.isCurrent) || subRecipe?.versions?.[0];
      if (subRecipe && subVersion) {
        const subEval = evaluateRecipeVersion(subRecipe, subVersion, {
          recipeMapById,
          visitedIds: nextVisited
        });
        if (subEval.costPerYield > 0) {
          resolvedUnitCost = subEval.costPerYield;
          costSource = 'SUB_RECIPE';
        }
      }
    }

    const lineCost = resolvedUnitCost !== null && resolvedUnitCost > 0 ? roundMoney(qty * resolvedUnitCost) : 0;
    if (qty > 0 && (resolvedUnitCost === null || resolvedUnitCost <= 0)) {
      hasUnpricedComponents = true;
    }

    totalCost = roundMoney(totalCost + lineCost);

    const abv =
      comp.abvPct !== null && comp.abvPct !== undefined
        ? Number(comp.abvPct)
        : comp.inventoryItem?.alcoholAbv !== null && comp.inventoryItem?.alcoholAbv !== undefined
          ? Number(comp.inventoryItem.alcoholAbv)
          : 0;

    if (countsInVolume && qty > 0) {
      liquidVolumeMl = roundQty(liquidVolumeMl + qty);
      if (abv > 0) {
        pureAlcoholMl = roundQty(pureAlcoholMl + qty * (abv / 100));
      }
    }

    return {
      id: comp.id,
      position: comp.position,
      inventoryItemId: comp.inventoryItemId || null,
      subRecipeId: comp.subRecipeId || null,
      itemName: comp.inventoryItem?.name || comp.subRecipe?.name || comp.label || 'Componente',
      sku: comp.inventoryItem?.sku || null,
      label: comp.label || comp.inventoryItem?.name || comp.subRecipe?.name || '',
      stage: comp.stage,
      quantity: qty,
      baseUnit,
      countsInVolume,
      abvPct: abv,
      unitBaseCost: resolvedUnitCost !== null ? roundQty(resolvedUnitCost) : null,
      lineCost,
      costSource,
      notes: comp.notes || ''
    };
  });

  const dilutionPct = Math.max(0, Number(version.dilutionPct || 0));
  const dilutionMl = roundQty(liquidVolumeMl * (dilutionPct / 100));
  const finalVolumeMl = roundQty(liquidVolumeMl + dilutionMl);
  const estimatedAbvPct = finalVolumeMl > 0 ? roundMoney((pureAlcoholMl / finalVolumeMl) * 100) : 0;

  const yieldQty = Math.max(0.0001, parseFloat(version.yieldQty || 1));
  const costPerYield = roundMoney(totalCost / yieldQty);
  const targetCmvPct = Number(version.targetCmvPct || 25);

  const suggestedPrice =
    !hasUnpricedComponents && costPerYield > 0 && targetCmvPct > 0
      ? roundMoney(costPerYield / (targetCmvPct / 100))
      : null;

  const salePrice = recipe?.product?.price ? roundMoney(parseFloat(recipe.product.price)) : null;
  const cmvPct =
    !hasUnpricedComponents && salePrice && salePrice > 0 && costPerYield > 0
      ? roundMoney((costPerYield / salePrice) * 100)
      : null;
  const grossMarginBrl =
    !hasUnpricedComponents && salePrice && salePrice > 0
      ? roundMoney(salePrice - costPerYield)
      : null;

  return {
    liquidVolumeMl: roundMoney(liquidVolumeMl),
    dilutionPct,
    dilutionMl: roundMoney(dilutionMl),
    finalVolumeMl: roundMoney(finalVolumeMl),
    pureAlcoholMl: roundMoney(pureAlcoholMl),
    estimatedAbvPct,
    totalCost: roundMoney(totalCost),
    costPerYield,
    hasUnpricedComponents,
    targetCmvPct,
    suggestedPrice,
    salePrice,
    cmvPct,
    grossMarginBrl,
    components: evaluatedComponents
  };
}

/**
 * Explode metas de doses por receita em necessidades consolidadas de insumos (em unidade-base),
 * aplicando a margem de quebra uma única vez no nível selecionado.
 */
export function explodeProductionPlan({ targets = [], recipeMapById = new Map(), defaultWastePct = 15 }) {
  const requirementsByItemId = new Map();

  function accumulate(recipe, dosesOrYieldQty, wasteMultiplier, visited = new Set()) {
    if (!recipe || visited.has(recipe.id)) return;
    const version = recipe.versions?.find((v) => v.isCurrent) || recipe.versions?.[0];
    if (!version) return;

    const nextVisited = new Set(visited);
    nextVisited.add(recipe.id);

    const yieldQty = Math.max(0.0001, parseFloat(version.yieldQty || 1));
    const factor = (dosesOrYieldQty * wasteMultiplier) / yieldQty;

    for (const comp of version.components || []) {
      const compQty = parseFloat(comp.quantity || 0) * factor;
      if (compQty <= 0) continue;

      if (comp.subRecipeId && recipeMapById.has(comp.subRecipeId)) {
        // Não reaplica margem de quebra recursivamente (quebra aplicada uma única vez no topo)
        accumulate(recipeMapById.get(comp.subRecipeId), compQty, 1, nextVisited);
        continue;
      }

      if (!comp.inventoryItemId || !comp.inventoryItem) continue;

      const inv = comp.inventoryItem;
      const existing = requirementsByItemId.get(inv.id);
      if (existing) {
        existing.requiredBaseQty = roundQty(existing.requiredBaseQty + compQty);
      } else {
        requirementsByItemId.set(inv.id, {
          inventoryItemId: inv.id,
          sku: inv.sku || null,
          name: inv.name,
          category: inv.category || 'Geral',
          baseUnit: normalizeBaseUnit(comp.baseUnit || inv.baseUnit) || 'un',
          packName: inv.packName || 'Unidade',
          packContent: roundQty(parseFloat(inv.packContent || inv.unitsPerPack || 1)),
          currentStockBase: stockQtyToBaseQty(parseFloat(inv.currentStock || 0), inv),
          requiredBaseQty: roundQty(compQty)
        });
      }
    }
  }

  for (const target of targets) {
    const recipe = recipeMapById.get(target.recipeId);
    const qty = Number(target.quantity || 0);
    if (!recipe || !(qty > 0)) continue;

    const wastePct =
      target.wasteMarginPct !== undefined && target.wasteMarginPct !== null
        ? Math.max(0, Number(target.wasteMarginPct))
        : Math.max(0, Number(defaultWastePct || 0));

    accumulate(recipe, qty, 1 + wastePct / 100);
  }

  return Array.from(requirementsByItemId.values())
    .map((row) => {
      const netBaseToBuy = roundQty(Math.max(0, row.requiredBaseQty - row.currentStockBase));
      const estimatedPacks = row.packContent > 0 ? Math.ceil(netBaseToBuy / row.packContent) : 0;
      return {
        ...row,
        netBaseToBuy,
        estimatedPacks
      };
    })
    .sort((a, b) => b.netBaseToBuy - a.netBaseToBuy);
}
