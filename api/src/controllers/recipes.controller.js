import prisma from '../config/db.js';
import {
  roundQty,
  roundMoney,
  normalizeBaseUnit,
  baseQtyToStockQty
} from '../services/procurementEngine.service.js';
import {
  evaluateRecipeVersion,
  explodeProductionPlan,
  getItemCostPerBaseUnit
} from '../services/recipeEngine.service.js';

const ALLOWED_RECIPE_KINDS = new Set(['DRINK', 'SUB_RECIPE', 'FOOD']);
const ALLOWED_STAGES = new Set(['PRE_BATCH', 'SERVICE', 'GARNISH', 'OPERATIONAL']);

function parsePositiveDecimal(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0 || num > 10000000) return null;
  return roundQty(num);
}

function parseNonNegativeDecimal(raw, fallback = 0) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const str = String(raw).trim();
  if (str.includes('-')) return null;
  const num = parseFloat(str.replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 10000000) return null;
  return roundQty(num);
}

function parseShelfLifeDays(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const parsed = parseInt(String(raw).trim(), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1825) return null;
  return parsed;
}

function buildLotCode(prefix = 'LT', date = new Date()) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${yy}${mm}${dd}-${rand}`;
}

function computeExpiresAt(manufacturedAt, shelfLifeDays) {
  const base = new Date(manufacturedAt);
  return new Date(base.getTime() + shelfLifeDays * 24 * 60 * 60 * 1000);
}

function classifyLotUrgency(lot, now = new Date()) {
  if (lot.status !== 'ACTIVE') return lot.status;
  const msLeft = new Date(lot.expiresAt).getTime() - now.getTime();
  if (msLeft <= 0) return 'EXPIRED';
  if (msLeft <= 24 * 60 * 60 * 1000) return 'EXPIRING_TODAY';
  if (msLeft <= 48 * 60 * 60 * 1000) return 'EXPIRING_48H';
  return 'OK';
}

function formatLotRecord(lot, unitName = '') {
  const now = new Date();
  const urgency = classifyLotUrgency(lot, now);
  const hoursRemaining = Math.round((new Date(lot.expiresAt).getTime() - now.getTime()) / (1000 * 60 * 60));

  return {
    id: lot.id,
    lotCode: lot.lotCode,
    origin: lot.origin,
    status: lot.status,
    urgency,
    hoursRemaining,
    inventoryItemId: lot.inventoryItemId,
    sku: lot.inventoryItem?.sku || null,
    itemName: lot.inventoryItem?.name || 'Item',
    category: lot.inventoryItem?.category || 'Geral',
    isPreparedItem: Boolean(lot.inventoryItem?.isPreparedItem),
    initialQty: roundQty(parseFloat(lot.initialQty || 0)),
    remainingQty: roundQty(parseFloat(lot.remainingQty || 0)),
    unitLabel: lot.unitLabel || lot.inventoryItem?.measureUnit || 'UN',
    manufacturedAt: lot.manufacturedAt.toISOString(),
    expiresAt: lot.expiresAt.toISOString(),
    shelfLifeDays: lot.shelfLifeDays,
    storageCondition: lot.storageCondition || lot.inventoryItem?.storageCondition || 'Refrigerado 2–8 °C',
    labelPrintedCount: lot.labelPrintedCount || 0,
    lastPrintedAt: lot.lastPrintedAt ? lot.lastPrintedAt.toISOString() : null,
    notes: lot.notes || '',
    createdByName: lot.createdBy?.name || 'Operador',
    discardedByName: lot.discardedBy?.name || null,
    discardedAt: lot.discardedAt ? lot.discardedAt.toISOString() : null,
    discardReason: lot.discardReason || '',
    unitName
  };
}

export const getMenuProductsForRecipes = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const products = await prisma.product.findMany({
      where: { unitId, isActive: true },
      include: { category: { select: { name: true, group: true } } },
      orderBy: { name: 'asc' }
    });

    return res.json(
      products.map((p) => {
        const parsedPrice = p.price !== null && p.price !== undefined ? roundMoney(parseFloat(p.price)) : null;
        return {
          id: p.id,
          name: p.name,
          category: p.category?.name || 'Geral',
          group: p.category?.group || '',
          price: parsedPrice,
          isDraft: Boolean(p.isDraft || (!p.isFree && parsedPrice === null))
        };
      })
    );
  } catch (error) {
    console.error('Erro ao listar produtos do cardápio para fichas:', error);
    return res.status(500).json({ error: 'Erro interno ao listar produtos do cardápio.' });
  }
};

export const getRecipes = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const recipes = await prisma.recipe.findMany({
      where: { unitId, isActive: true },
      include: {
        product: { select: { id: true, name: true, price: true, isDraft: true } },
        outputInventoryItem: true,
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            createdBy: { select: { name: true } },
            components: {
              orderBy: { position: 'asc' },
              include: {
                inventoryItem: true,
                subRecipe: { select: { id: true, name: true } }
              }
            }
          }
        }
      },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }]
    });

    const recipeMapById = new Map(recipes.map((r) => [r.id, r]));

    const formatted = recipes.map((r) => {
      const currentVersion = r.versions.find((v) => v.isCurrent) || r.versions[0] || null;
      const evaluation = evaluateRecipeVersion(r, currentVersion, { recipeMapById });
      const productPrice =
        r.product?.price !== null && r.product?.price !== undefined
          ? roundMoney(parseFloat(r.product.price))
          : null;

      return {
        id: r.id,
        name: r.name,
        variantName: r.variantName || '',
        kind: r.kind,
        category: r.category || '',
        isDraft: Boolean(r.isDraft),
        productId: r.productId || null,
        productName: r.product?.name || null,
        productPrice,
        productIsDraft: Boolean(r.product?.isDraft),
        outputInventoryItemId: r.outputInventoryItemId || null,
        outputInventoryItemName: r.outputInventoryItem?.name || null,
        outputInventoryItemIsDraft: Boolean(r.outputInventoryItem?.isDraft),
        outputInventoryUnit: r.outputInventoryItem?.measureUnit || null,
        outputInventoryBaseUnit: r.outputInventoryItem?.baseUnit || null,
        versionsCount: r.versions.length,
        currentVersion: currentVersion
          ? {
              id: currentVersion.id,
              versionNumber: currentVersion.versionNumber,
              isFrozen: currentVersion.isFrozen,
              yieldQty: roundQty(parseFloat(currentVersion.yieldQty || 1)),
              yieldUnit: currentVersion.yieldUnit,
              glassware: currentVersion.glassware || '',
              technique: currentVersion.technique || '',
              dilutionPct: Number(currentVersion.dilutionPct || 0),
              wasteMarginPct: Number(currentVersion.wasteMarginPct || 15),
              targetCmvPct: Number(currentVersion.targetCmvPct || 25),
              shelfLifeDays: currentVersion.shelfLifeDays ?? r.outputInventoryItem?.openedShelfLifeDays ?? null,
              storageCondition: currentVersion.storageCondition || r.outputInventoryItem?.storageCondition || '',
              procedure: currentVersion.procedure || '',
              notes: currentVersion.notes || '',
              createdByName: currentVersion.createdBy?.name || 'Sistema',
              createdAt: currentVersion.createdAt.toISOString()
            }
          : null,
        evaluation
      };
    });

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao listar fichas técnicas:', error);
    return res.status(500).json({ error: 'Erro interno ao listar fichas técnicas.' });
  }
};

export const saveRecipe = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 160);
    if (!cleanName) {
      return res.status(400).json({ error: 'Informe o nome da ficha técnica.' });
    }

    const kind = ALLOWED_RECIPE_KINDS.has(String(data.kind || '').toUpperCase())
      ? String(data.kind).toUpperCase()
      : 'DRINK';

    const yieldQty = parsePositiveDecimal(data.yieldQty ?? 1);
    if (yieldQty === null) {
      return res.status(400).json({ error: 'Informe um rendimento maior que zero.' });
    }

    const dilutionPct = parseNonNegativeDecimal(data.dilutionPct, 0);
    const wasteMarginPct = parseNonNegativeDecimal(data.wasteMarginPct, 15);
    const targetCmvPct = parsePositiveDecimal(data.targetCmvPct ?? 25) ?? 25;
    const shelfLifeDays = parseShelfLifeDays(data.shelfLifeDays);

    if (dilutionPct === null || wasteMarginPct === null) {
      return res.status(400).json({ error: 'Diluição e margem de quebra não podem ser negativas.' });
    }

    const rawComponents = Array.isArray(data.components) ? data.components : [];
    const normalizedComponents = [];
    for (let i = 0; i < rawComponents.length; i++) {
      const c = rawComponents[i];
      const qty = parsePositiveDecimal(c?.quantity);
      if (qty === null) continue;

      const stage = ALLOWED_STAGES.has(String(c?.stage || '').toUpperCase())
        ? String(c.stage).toUpperCase()
        : 'SERVICE';
      const baseUnit = normalizeBaseUnit(c?.baseUnit) || 'un';
      const abvPct =
        c?.abvPct === '' || c?.abvPct === null || c?.abvPct === undefined
          ? null
          : parseNonNegativeDecimal(c.abvPct, 0);
      const manualUnitCost =
        c?.manualUnitCost === '' || c?.manualUnitCost === null || c?.manualUnitCost === undefined
          ? null
          : parseNonNegativeDecimal(c.manualUnitCost, 0);

      normalizedComponents.push({
        position: i,
        inventoryItemId: c?.inventoryItemId ? String(c.inventoryItemId).trim() : null,
        subRecipeId: c?.subRecipeId ? String(c.subRecipeId).trim() : null,
        label: c?.label ? String(c.label).trim().slice(0, 140) : null,
        stage,
        quantity: qty,
        baseUnit,
        countsInVolume: Boolean(c?.countsInVolume) && baseUnit === 'ml',
        abvPct,
        manualUnitCost,
        notes: c?.notes ? String(c.notes).trim().slice(0, 255) : null
      });
    }

    const isDraft = Boolean(data.isDraft);

    if (!isDraft && normalizedComponents.length === 0) {
      return res.status(400).json({
        error: 'Adicione ao menos um componente válido ou salve a ficha como rascunho.'
      });
    }

    const saved = await prisma.$transaction(async (tx) => {
      let recipe;
      let nextVersionNumber = 1;

      if (data.id) {
        const existing = await tx.recipe.findFirst({
          where: { id: String(data.id), unitId },
          include: {
            versions: {
              orderBy: { versionNumber: 'desc' },
              take: 1
            }
          }
        });
        if (!existing) {
          throw { status: 404, message: 'Ficha técnica não encontrada nesta unidade.' };
        }

        nextVersionNumber = (existing.versions[0]?.versionNumber || 0) + 1;

        recipe = await tx.recipe.update({
          where: { id: existing.id },
          data: {
            name: cleanName,
            variantName: data.variantName ? String(data.variantName).trim().slice(0, 120) : null,
            kind,
            category: data.category ? String(data.category).trim().slice(0, 60) : null,
            isDraft,
            productId: data.productId ? String(data.productId).trim() : null,
            outputInventoryItemId: data.outputInventoryItemId ? String(data.outputInventoryItemId).trim() : null
          }
        });

        await tx.recipeVersion.updateMany({
          where: { recipeId: recipe.id, isCurrent: true },
          data: { isCurrent: false }
        });
      } else {
        recipe = await tx.recipe.create({
          data: {
            unitId,
            name: cleanName,
            variantName: data.variantName ? String(data.variantName).trim().slice(0, 120) : null,
            kind,
            category: data.category ? String(data.category).trim().slice(0, 60) : null,
            isDraft,
            productId: data.productId ? String(data.productId).trim() : null,
            outputInventoryItemId: data.outputInventoryItemId ? String(data.outputInventoryItemId).trim() : null
          }
        });
      }

      const version = await tx.recipeVersion.create({
        data: {
          recipeId: recipe.id,
          versionNumber: nextVersionNumber,
          isCurrent: true,
          yieldQty,
          yieldUnit: String(data.yieldUnit || (kind === 'SUB_RECIPE' ? 'ml' : 'dose')).trim().slice(0, 20),
          glassware: data.glassware ? String(data.glassware).trim().slice(0, 80) : null,
          technique: data.technique ? String(data.technique).trim().slice(0, 80) : null,
          dilutionPct,
          wasteMarginPct,
          targetCmvPct,
          shelfLifeDays,
          storageCondition: data.storageCondition ? String(data.storageCondition).trim().slice(0, 80) : null,
          procedure: data.procedure ? String(data.procedure).trim().slice(0, 4000) : null,
          notes: data.notes ? String(data.notes).trim().slice(0, 1000) : null,
          createdById: actorId,
          components: {
            create: normalizedComponents
          }
        }
      });

      if (!isDraft && recipe.outputInventoryItemId) {
        await tx.inventoryItem.updateMany({
          where: { id: recipe.outputInventoryItemId, unitId },
          data: {
            isPreparedItem: true,
            requiresValidityLabel: true,
            ...(shelfLifeDays ? { openedShelfLifeDays: shelfLifeDays } : {}),
            ...(data.storageCondition ? { storageCondition: String(data.storageCondition).trim().slice(0, 80) } : {})
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: data.id ? 'RECIPE_VERSION_CREATED' : 'RECIPE_CREATED',
          entityType: 'Recipe',
          entityId: recipe.id,
          details: {
            name: cleanName,
            kind,
            isDraft,
            versionNumber: nextVersionNumber,
            componentsCount: normalizedComponents.length
          }
        }
      });

      return { recipe, version };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(data.id ? 200 : 201).json({
      success: true,
      recipe: saved.recipe,
      version: saved.version
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao salvar ficha técnica:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar ficha técnica.' });
  }
};

export const deactivateRecipe = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;
    const existing = await prisma.recipe.findFirst({ where: { id, unitId, isActive: true } });
    if (!existing) return res.status(404).json({ error: 'Ficha técnica não encontrada.' });

    await prisma.recipe.update({
      where: { id: existing.id },
      data: { isActive: false }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao desativar ficha técnica:', error);
    return res.status(500).json({ error: 'Erro interno ao remover ficha técnica.' });
  }
};

export const produceRecipeBatch = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { recipeId, multiplier = 1, shelfLifeDays: overrideShelfLife, storageCondition: overrideStorage, notes } = req.body || {};

    const mult = parsePositiveDecimal(multiplier);
    if (!recipeId || mult === null) {
      return res.status(400).json({ error: 'Selecione uma ficha técnica e um multiplicador maior que zero.' });
    }

    const now = new Date();

    const outcome = await prisma.$transaction(async (tx) => {
      const unit = await tx.unit.findUnique({ where: { id: unitId }, select: { name: true } });
      const recipe = await tx.recipe.findFirst({
        where: { id: String(recipeId), unitId, isActive: true },
        include: {
          outputInventoryItem: true,
          versions: {
            where: { isCurrent: true },
            take: 1,
            include: {
              components: {
                include: { inventoryItem: true }
              }
            }
          }
        }
      });

      if (!recipe) {
        throw { status: 404, message: 'Ficha técnica não encontrada.' };
      }

      if (recipe.isDraft) {
        throw {
          status: 400,
          message: 'Esta ficha técnica está salva como rascunho e bloqueada para produção. Finalize o rascunho antes de produzir lotes.'
        };
      }

      const version = recipe.versions[0];
      if (!version) {
        throw { status: 400, message: 'Esta ficha não possui versão ativa.' };
      }

      if (!version.components || version.components.length === 0) {
        throw { status: 400, message: 'Esta ficha não possui componentes cadastrados para produzir lote.' };
      }

      if (!recipe.outputInventoryItem) {
        throw {
          status: 400,
          message: 'Vincule um "Item Preparado de Saída" na ficha técnica antes de produzir um lote.'
        };
      }

      const outputItem = recipe.outputInventoryItem;
      if (outputItem.isDraft) {
        throw {
          status: 400,
          message: `O item preparado "${outputItem.name}" ainda está em rascunho no estoque. Confirme sua embalagem antes de produzir.`
        };
      }

      const draftComponent = version.components.find((c) => c.inventoryItem?.isDraft);
      if (draftComponent) {
        throw {
          status: 400,
          message: `O insumo "${draftComponent.inventoryItem.name}" está em rascunho sem embalagem confirmada e bloqueia a produção do lote.`
        };
      }

      const shelfLifeDays =
        parseShelfLifeDays(overrideShelfLife) ??
        version.shelfLifeDays ??
        outputItem.openedShelfLifeDays ??
        3;

      const storageCondition =
        String(overrideStorage || version.storageCondition || outputItem.storageCondition || 'Refrigerado 2–8 °C')
          .trim()
          .slice(0, 80);

      const yieldQtyBase = roundQty(parseFloat(version.yieldQty || 1) * mult);
      const producedStockQty = baseQtyToStockQty(yieldQtyBase, outputItem);
      const finalProducedQty = producedStockQty > 0 ? producedStockQty : yieldQtyBase;

      const lotCode = buildLotCode('PR', now);
      const expiresAt = computeExpiresAt(now, shelfLifeDays);

      let totalBatchCost = 0;
      const rawDeductions = [];

      for (const comp of version.components) {
        if (!comp.inventoryItemId || !comp.inventoryItem) continue;
        const neededBaseQty = roundQty(parseFloat(comp.quantity || 0) * mult);
        if (neededBaseQty <= 0) continue;

        const deductStockQty = baseQtyToStockQty(neededBaseQty, comp.inventoryItem);
        const unitBaseCost = getItemCostPerBaseUnit(comp.inventoryItem) || 0;
        const lineCost = roundMoney(neededBaseQty * unitBaseCost);
        totalBatchCost = roundMoney(totalBatchCost + lineCost);

        rawDeductions.push({
          item: comp.inventoryItem,
          deductStockQty,
          unitCost: parseFloat(comp.inventoryItem.averageCost || 0)
        });
      }

      const batchUnitCost = finalProducedQty > 0 ? roundQty(totalBatchCost / finalProducedQty) : 0;

      const batch = await tx.productionBatch.create({
        data: {
          unitId,
          recipeId: recipe.id,
          recipeVersionId: version.id,
          outputInventoryItemId: outputItem.id,
          lotCode,
          multiplier: mult,
          producedQty: finalProducedQty,
          unitCost: batchUnitCost,
          totalCost: totalBatchCost,
          producedById: actorId,
          producedAt: now,
          notes: notes ? String(notes).trim().slice(0, 1000) : null
        }
      });

      for (const ded of rawDeductions) {
        if (ded.deductStockQty <= 0) continue;

        await tx.inventoryItem.update({
          where: { id: ded.item.id },
          data: {
            currentStock: {
              decrement: ded.deductStockQty
            }
          }
        });

        await tx.stockMovement.create({
          data: {
            inventoryItemId: ded.item.id,
            actorId,
            productionBatchId: batch.id,
            kind: 'CONSUMPTION',
            quantity: ded.deductStockQty,
            unitCost: ded.unitCost,
            reason: `Produção Lote ${lotCode}`,
            notes: `Matéria-prima para ${recipe.name} (${finalProducedQty} ${outputItem.measureUnit})`
          }
        });
      }

      const prevStock = roundQty(parseFloat(outputItem.currentStock || 0));
      const prevAvg = parseFloat(outputItem.averageCost || 0);
      const nextStock = roundQty(Math.max(0, prevStock) + finalProducedQty);
      const nextAvg =
        batchUnitCost > 0
          ? prevStock > 0
            ? roundQty(((prevStock * prevAvg) + (finalProducedQty * batchUnitCost)) / nextStock)
            : batchUnitCost
          : prevAvg;

      await tx.inventoryItem.update({
        where: { id: outputItem.id },
        data: {
          currentStock: nextStock,
          averageCost: nextAvg,
          isPreparedItem: true,
          requiresValidityLabel: true
        }
      });

      const createdLot = await tx.inventoryLot.create({
        data: {
          unitId,
          inventoryItemId: outputItem.id,
          productionBatchId: batch.id,
          lotCode,
          origin: 'PRODUCED',
          status: 'ACTIVE',
          initialQty: finalProducedQty,
          remainingQty: finalProducedQty,
          unitLabel: outputItem.measureUnit,
          manufacturedAt: now,
          expiresAt,
          shelfLifeDays,
          storageCondition,
          notes: notes ? String(notes).trim().slice(0, 255) : `Produzido via ficha ${recipe.name} (v${version.versionNumber})`,
          createdById: actorId
        },
        include: {
          inventoryItem: true,
          createdBy: { select: { name: true } }
        }
      });

      await tx.stockMovement.create({
        data: {
          inventoryItemId: outputItem.id,
          actorId,
          productionBatchId: batch.id,
          inventoryLotId: createdLot.id,
          kind: 'RECEIPT',
          quantity: finalProducedQty,
          unitCost: batchUnitCost,
          reason: `Produção Interna Lote ${lotCode}`,
          notes: `Validade ${shelfLifeDays}d · ${storageCondition}`
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'PRODUCTION_BATCH_CREATED',
          entityType: 'ProductionBatch',
          entityId: batch.id,
          details: {
            recipeName: recipe.name,
            lotCode,
            producedQty: finalProducedQty,
            totalCost: totalBatchCost,
            shelfLifeDays
          }
        }
      });

      return { batch, lot: formatLotRecord(createdLot, unit?.name || '') };
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      batch: outcome.batch,
      lot: outcome.lot
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao produzir lote:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar produção do lote.' });
  }
};

export const previewProductionPlan = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { targets = [], defaultWastePct = 15, createRequisition = false, sector = 'Bar', eventLabel = '' } = req.body || {};

    if (!Array.isArray(targets) || targets.length === 0) {
      return res.status(400).json({ error: 'Informe ao menos uma ficha com meta de doses.' });
    }

    const recipes = await prisma.recipe.findMany({
      where: { unitId, isActive: true, isDraft: false },
      include: {
        versions: {
          where: { isCurrent: true },
          include: {
            components: {
              include: { inventoryItem: true }
            }
          }
        }
      }
    });

    const recipeMapById = new Map(recipes.map((r) => [r.id, r]));
    const consolidated = explodeProductionPlan({ targets, recipeMapById, defaultWastePct });

    if (createRequisition) {
      const toOrder = consolidated.filter((r) => r.netBaseToBuy > 0);
      if (toOrder.length === 0) {
        return res.status(400).json({ error: 'O estoque atual já cobre toda a meta simulada.' });
      }

      const actorId = req.user.id;
      const created = await prisma.$transaction(async (tx) => {
        const reqRecord = await tx.purchaseRequisition.create({
          data: {
            unitId,
            createdById: actorId,
            sector: String(sector || 'Bar').trim().slice(0, 80),
            eventLabel: String(eventLabel || 'Plano de Produção').trim().slice(0, 120),
            source: 'Plano de Produção',
            status: 'QUOTING',
            items: {
              create: toOrder.map((row) => ({
                inventoryItemId: row.inventoryItemId,
                requestedBaseQty: row.netBaseToBuy,
                requestedPacks: row.estimatedPacks,
                originTag: 'Plano Produção'
              }))
            }
          }
        });

        const round = await tx.quoteRound.create({
          data: {
            unitId,
            requisitionId: reqRecord.id,
            title: `Cotação Produção · ${String(eventLabel || sector || 'Bar').trim()}`,
            referenceDate: new Date(),
            status: 'OPEN'
          }
        });

        return { requisition: reqRecord, quoteRound: round };
      });

      const io = req.app.get('io');
      if (io) io.emit('stock_updated', { unitId });

      return res.status(201).json({
        success: true,
        consolidated,
        requisition: created.requisition,
        quoteRound: created.quoteRound
      });
    }

    return res.json({ consolidated });
  } catch (error) {
    console.error('Erro ao simular plano de produção:', error);
    return res.status(500).json({ error: 'Erro interno ao explodir plano de produção.' });
  }
};

export const getProductionBatches = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const batches = await prisma.productionBatch.findMany({
      where: { unitId },
      include: {
        recipe: { select: { name: true, variantName: true } },
        outputInventoryItem: { select: { name: true, measureUnit: true } },
        producedBy: { select: { name: true } },
        lots: { select: { id: true, expiresAt: true, status: true } }
      },
      orderBy: { producedAt: 'desc' },
      take: 60
    });

    return res.json(
      batches.map((b) => ({
        id: b.id,
        lotCode: b.lotCode,
        recipeName: b.recipe?.name || 'Ficha',
        variantName: b.recipe?.variantName || '',
        outputName: b.outputInventoryItem?.name || 'Preparado',
        unit: b.outputInventoryItem?.measureUnit || 'UN',
        multiplier: roundQty(parseFloat(b.multiplier || 1)),
        producedQty: roundQty(parseFloat(b.producedQty || 0)),
        unitCost: roundQty(parseFloat(b.unitCost || 0)),
        totalCost: roundMoney(parseFloat(b.totalCost || 0)),
        producedByName: b.producedBy?.name || 'Operador',
        producedAt: b.producedAt.toISOString(),
        lotId: b.lots[0]?.id || null,
        expiresAt: b.lots[0]?.expiresAt ? b.lots[0].expiresAt.toISOString() : null,
        lotStatus: b.lots[0]?.status || null
      }))
    );
  } catch (error) {
    console.error('Erro ao listar lotes produzidos:', error);
    return res.status(500).json({ error: 'Erro interno ao listar histórico de produção.' });
  }
};

export const getInventoryLots = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const statusFilter = String(req.query.status || 'ACTIVE').toUpperCase();

    const [unit, lots] = await Promise.all([
      prisma.unit.findUnique({ where: { id: unitId }, select: { name: true } }),
      prisma.inventoryLot.findMany({
        where: {
          unitId,
          ...(statusFilter !== 'ALL' ? { status: statusFilter } : {})
        },
        include: {
          inventoryItem: true,
          createdBy: { select: { name: true } },
          discardedBy: { select: { name: true } }
        },
        orderBy: [{ status: 'asc' }, { expiresAt: 'asc' }],
        take: 250
      })
    ]);

    const formatted = lots.map((l) => formatLotRecord(l, unit?.name || ''));

    const summary = {
      activeCount: formatted.filter((l) => l.status === 'ACTIVE').length,
      expiredCount: formatted.filter((l) => l.urgency === 'EXPIRED').length,
      expiringTodayCount: formatted.filter((l) => l.urgency === 'EXPIRING_TODAY').length,
      expiring48hCount: formatted.filter((l) => l.urgency === 'EXPIRING_48H').length,
      okCount: formatted.filter((l) => l.urgency === 'OK').length
    };

    return res.json({ summary, lots: formatted });
  } catch (error) {
    console.error('Erro ao listar controle de validade:', error);
    return res.status(500).json({ error: 'Erro interno ao listar lotes e validades.' });
  }
};

export const openInventoryLot = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const {
      inventoryItemId,
      quantity,
      shelfLifeDays: incomingDays,
      storageCondition: incomingStorage,
      saveDefaultsOnItem = true,
      notes
    } = req.body || {};

    if (!inventoryItemId) {
      return res.status(400).json({ error: 'Selecione o produto que está sendo aberto ou manipulado.' });
    }

    const now = new Date();

    const formattedLot = await prisma.$transaction(async (tx) => {
      const [unit, item] = await Promise.all([
        tx.unit.findUnique({ where: { id: unitId }, select: { name: true } }),
        tx.inventoryItem.findFirst({ where: { id: String(inventoryItemId), unitId, isActive: true } })
      ]);

      if (!item) {
        throw { status: 404, message: 'Item de estoque não encontrado nesta unidade.' };
      }

      const shelfLifeDays = parseShelfLifeDays(incomingDays) ?? item.openedShelfLifeDays;
      if (!shelfLifeDays) {
        throw {
          status: 400,
          message: 'Informe a quantidade de dias de validade após abertura para este produto.'
        };
      }

      const qty = parsePositiveDecimal(quantity) ?? roundQty(parseFloat(item.unitsPerPack || 1));
      const storageCondition =
        String(incomingStorage || item.storageCondition || 'Refrigerado 2–8 °C')
          .trim()
          .slice(0, 80);

      if (saveDefaultsOnItem) {
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            requiresValidityLabel: true,
            openedShelfLifeDays: shelfLifeDays,
            storageCondition
          }
        });
      }

      const lotCode = buildLotCode(item.isPreparedItem ? 'PR' : 'AB', now);
      const expiresAt = computeExpiresAt(now, shelfLifeDays);

      const created = await tx.inventoryLot.create({
        data: {
          unitId,
          inventoryItemId: item.id,
          lotCode,
          origin: item.isPreparedItem ? 'PRODUCED' : 'OPENED',
          status: 'ACTIVE',
          initialQty: qty,
          remainingQty: qty,
          unitLabel: item.measureUnit,
          manufacturedAt: now,
          expiresAt,
          shelfLifeDays,
          storageCondition,
          notes: notes ? String(notes).trim().slice(0, 255) : null,
          createdById: actorId
        },
        include: {
          inventoryItem: true,
          createdBy: { select: { name: true } }
        }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'INVENTORY_LOT_OPENED',
          entityType: 'InventoryLot',
          entityId: created.id,
          details: {
            itemName: item.name,
            lotCode,
            shelfLifeDays,
            expiresAt: expiresAt.toISOString()
          }
        }
      });

      return formatLotRecord(created, unit?.name || '');
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({ success: true, lot: formattedLot });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao registrar abertura / etiqueta de validade:', error);
    return res.status(500).json({ error: 'Erro interno ao gerar lote de validade.' });
  }
};

export const markLotPrinted = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.inventoryLot.findFirst({ where: { id, unitId } });
    if (!existing) return res.status(404).json({ error: 'Lote não encontrado.' });

    const updated = await prisma.inventoryLot.update({
      where: { id: existing.id },
      data: {
        labelPrintedCount: { increment: 1 },
        lastPrintedAt: new Date()
      }
    });

    return res.json({ success: true, labelPrintedCount: updated.labelPrintedCount });
  } catch (error) {
    console.error('Erro ao registrar impressão de etiqueta:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar impressão da etiqueta.' });
  }
};

export const consumeInventoryLot = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.inventoryLot.findFirst({ where: { id, unitId } });
    if (!existing) return res.status(404).json({ error: 'Lote não encontrado.' });

    await prisma.inventoryLot.update({
      where: { id: existing.id },
      data: {
        status: 'CONSUMED',
        remainingQty: 0
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao finalizar lote:', error);
    return res.status(500).json({ error: 'Erro interno ao marcar lote como consumido.' });
  }
};

export const discardInventoryLot = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const { reason = 'Vencimento / Validade expirada', deductStock = true, discardQty = null } = req.body || {};

    await prisma.$transaction(async (tx) => {
      const lot = await tx.inventoryLot.findFirst({
        where: { id, unitId },
        include: { inventoryItem: true }
      });

      if (!lot) throw { status: 404, message: 'Lote não encontrado.' };
      if (lot.status !== 'ACTIVE') {
        throw { status: 409, message: 'Este lote já foi encerrado ou descartado.' };
      }

      const qtyToDiscard = parsePositiveDecimal(discardQty) ?? roundQty(parseFloat(lot.remainingQty || 0));

      await tx.inventoryLot.update({
        where: { id: lot.id },
        data: {
          status: 'DISCARDED',
          remainingQty: 0,
          discardedById: actorId,
          discardedAt: new Date(),
          discardReason: String(reason || 'Vencimento').trim().slice(0, 255)
        }
      });

      if (deductStock && qtyToDiscard > 0 && lot.inventoryItem) {
        const current = roundQty(parseFloat(lot.inventoryItem.currentStock || 0));
        const actualDeduct = roundQty(Math.min(current, qtyToDiscard));

        if (actualDeduct > 0) {
          await tx.inventoryItem.update({
            where: { id: lot.inventoryItemId },
            data: {
              currentStock: roundQty(Math.max(0, current - actualDeduct))
            }
          });

          await tx.stockMovement.create({
            data: {
              inventoryItemId: lot.inventoryItemId,
              actorId,
              inventoryLotId: lot.id,
              kind: 'LOSS',
              quantity: actualDeduct,
              unitCost: parseFloat(lot.inventoryItem.averageCost || 0),
              reason: `Descarte Validade (Lote ${lot.lotCode})`,
              notes: String(reason || 'Vencimento').trim().slice(0, 255)
            }
          });
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'INVENTORY_LOT_DISCARDED',
          entityType: 'InventoryLot',
          entityId: lot.id,
          details: {
            lotCode: lot.lotCode,
            itemName: lot.inventoryItem?.name || '',
            qtyToDiscard,
            deductStock: Boolean(deductStock),
            reason
          }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao descartar lote:', error);
    return res.status(500).json({ error: 'Erro interno ao descartar lote vencido.' });
  }
};
