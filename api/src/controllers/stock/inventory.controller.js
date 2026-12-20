import prisma from '../../config/db.js';
import { syncImageField, deleteMediaKey } from '../../services/storage.service.js';
import {
  MANAGER_ROLES,
  INVENTORY_ITEM_FULL_INCLUDE,
  roundQty,
  roundMoney,
  normalizeSearch,
  parsePositiveDecimal,
  parseNonNegativeDecimal,
  parseOptionalShelfLifeDays,
  inferBaseUnit,
  normalizeCatalogStatus,
  normalizePendingReason,
  formatPackRecord,
  formatInventoryItemPayload,
  resolveOrCreateSupplier
} from './stock.helpers.js';

export const searchInventoryCandidates = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawQuery = normalizeSearch(req.query.q);
    const rawBarcode = String(req.query.barcode || '').trim().replace(/\s+/g, '');
    const excludeId = String(req.query.excludeId || '').trim();

    if (rawQuery.length < 2 && rawBarcode.length < 3) {
      return res.json([]);
    }

    const tokens = rawQuery.split(/\s+/).filter((t) => t.length >= 2);

    const allItems = await prisma.inventoryItem.findMany({
      where: {
        unitId,
        ...(excludeId ? { id: { not: excludeId } } : {})
      },
      include: INVENTORY_ITEM_FULL_INCLUDE,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
    });

    const scored = [];
    const now = new Date();

    for (const item of allItems) {
      const packBarcodes = (item.packRecords || []).map((p) => String(p.barcode || '').trim()).filter(Boolean);
      const itemBarcode = String(item.barcode || '').trim();
      const allBarcodes = [itemBarcode, ...packBarcodes].filter(Boolean);

      let score = 0;

      if (rawBarcode) {
        if (allBarcodes.some((b) => b === rawBarcode)) score += 100;
        else if (allBarcodes.some((b) => b.includes(rawBarcode))) score += 50;
      }

      if (tokens.length > 0) {
        const hay = normalizeSearch(
          `${item.name || ''} ${item.brand || ''} ${item.variant || ''} ${item.sku || ''} ${allBarcodes.join(' ')}`
        );
        const exactName = normalizeSearch(item.name);

        if (exactName === rawQuery) score += 80;
        else if (exactName.includes(rawQuery)) score += 45;

        let matchedTokens = 0;
        for (const token of tokens) {
          if (hay.includes(token)) matchedTokens += 1;
        }
        if (matchedTokens === tokens.length) score += 30 + matchedTokens * 5;
        else if (matchedTokens > 0) score += matchedTokens * 10;
      }

      if (score > 0) {
        scored.push({ score, item: formatInventoryItemPayload(item, now) });
      }
    }

    scored.sort((a, b) => b.score - a.score || Number(b.item.isActive) - Number(a.item.isActive));

    return res.json(scored.slice(0, 15).map((entry) => entry.item));
  } catch (error) {
    console.error('Erro ao buscar candidatos de insumo:', error);
    return res.status(500).json({ error: 'Erro interno ao pesquisar insumos existentes.' });
  }
};

export const getInventoryItems = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const includeInactive = req.query.includeInactive === 'true';
    const now = new Date();

    const items = await prisma.inventoryItem.findMany({
      where: {
        unitId,
        ...(includeInactive ? {} : { isActive: true })
      },
      include: INVENTORY_ITEM_FULL_INCLUDE,
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }]
    });

    return res.json(items.map((item) => formatInventoryItemPayload(item, now)));
  } catch (error) {
    console.error('Erro ao buscar itens de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar estoque.' });
  }
};

export const getInventoryItemLinks = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const item = await prisma.inventoryItem.findFirst({
      where: { id, unitId },
      include: {
        packRecords: {
          where: { isActive: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
        },
        quoteOfferRecords: {
          include: {
            supplier: { select: { name: true } },
            quoteRound: { select: { id: true, title: true, status: true } }
          },
          orderBy: { createdAt: 'desc' },
          take: 15
        },
        purchaseOrderItemRecords: {
          include: {
            purchaseOrder: {
              select: {
                id: true,
                externalRef: true,
                status: true,
                createdAt: true,
                supplier: { select: { name: true } }
              }
            }
          },
          orderBy: { purchaseOrder: { createdAt: 'desc' } },
          take: 15
        },
        recipeComponentRecords: {
          include: {
            recipeVersion: {
              select: {
                versionNumber: true,
                isCurrent: true,
                recipe: { select: { id: true, name: true, variantName: true, isActive: true } }
              }
            }
          }
        },
        productStockComponentRecords: {
          include: {
            product: { select: { id: true, name: true, isActive: true } }
          }
        },
        _count: {
          select: {
            quoteOfferRecords: true,
            purchaseOrderItemRecords: true,
            stockReceiptItemRecords: true,
            recipeComponentRecords: true,
            producedByRecipes: true,
            productStockComponentRecords: true,
            inventoryLotRecords: true,
            stockMovementRecords: true
          }
        }
      }
    });

    if (!item) {
      return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
    }

    const uniqueRecipes = new Map();
    for (const rc of item.recipeComponentRecords || []) {
      const rec = rc.recipeVersion?.recipe;
      if (rec && !uniqueRecipes.has(rec.id)) {
        uniqueRecipes.set(rec.id, {
          id: rec.id,
          name: rec.variantName ? `${rec.name} · ${rec.variantName}` : rec.name,
          isActive: rec.isActive
        });
      }
    }

    return res.json({
      id: item.id,
      name: item.name,
      brand: item.brand || '',
      variant: item.variant || '',
      isActive: item.isActive,
      catalogStatus: item.catalogStatus,
      packsCount: (item.packRecords || []).length,
      counts: item._count,
      quoteOffers: (item.quoteOfferRecords || []).map((q) => ({
        id: q.id,
        roundTitle: q.quoteRound?.title || 'Rodada',
        roundStatus: q.quoteRound?.status || '',
        supplierName: q.supplier?.name || 'Fornecedor',
        packName: q.offeredPackName || 'Embalagem',
        packContent: roundQty(parseFloat(q.offeredPackContent || 0)),
        packPrice: roundMoney(parseFloat(q.packPrice || 0)),
        status: q.status,
        createdAt: q.createdAt.toISOString()
      })),
      purchaseOrders: (item.purchaseOrderItemRecords || []).map((line) => ({
        id: line.purchaseOrder?.id,
        shortCode: line.purchaseOrder?.externalRef || `PO-${String(line.purchaseOrder?.id || '').slice(0, 6).toUpperCase()}`,
        supplierName: line.purchaseOrder?.supplier?.name || 'Fornecedor',
        status: line.purchaseOrder?.status || '',
        quantity: roundQty(parseFloat(line.quantity || 0)),
        createdAt: line.purchaseOrder?.createdAt?.toISOString() || null
      })),
      recipes: Array.from(uniqueRecipes.values()),
      menuProducts: (item.productStockComponentRecords || []).map((p) => ({
        id: p.product?.id,
        name: p.product?.name || 'Produto',
        isActive: Boolean(p.product?.isActive),
        quantity: roundQty(parseFloat(p.quantity || 0))
      }))
    });
  } catch (error) {
    console.error('Erro ao consultar vínculos do insumo:', error);
    return res.status(500).json({ error: 'Erro interno ao consultar vínculos do insumo.' });
  }
};

export const saveInventoryItem = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const effectiveRole = req.user.effectiveRole || req.user.role;
    const canAdjustBalance = MANAGER_ROLES.includes(effectiveRole);
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 120);
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome do item de estoque é obrigatório.' });
    }

    const cleanIdempotencyKey =
      !data.id && data.idempotencyKey
        ? String(data.idempotencyKey).trim().slice(0, 80) || null
        : null;

    if (cleanIdempotencyKey) {
      const alreadyCreated = await prisma.inventoryItem.findFirst({
        where: { unitId, idempotencyKey: cleanIdempotencyKey },
        include: INVENTORY_ITEM_FULL_INCLUDE
      });
      if (alreadyCreated) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          item: formatInventoryItemPayload(alreadyCreated)
        });
      }
    }

    const hasIncomingPacksArray = Array.isArray(data.packs);
    const normalizedPacks = [];

    if (hasIncomingPacksArray) {
      for (const rawPack of data.packs) {
        const cleanPackName = String(rawPack?.packName || '').trim().slice(0, 60);
        if (!cleanPackName) continue;

        const rawContentEmpty =
          rawPack?.packContent === '' || rawPack?.packContent === null || rawPack?.packContent === undefined;
        const parsedContent = rawContentEmpty ? null : parsePositiveDecimal(rawPack.packContent);
        if (!rawContentEmpty && parsedContent === null) {
          return res.status(400).json({
            error: `Conteúdo inválido na embalagem "${cleanPackName}". Informe um número maior que zero ou deixe vazio se ainda não confirmado.`
          });
        }

        normalizedPacks.push({
          id: rawPack?.id ? String(rawPack.id).trim() : null,
          packName: cleanPackName,
          packContent: parsedContent,
          barcode: rawPack?.barcode ? String(rawPack.barcode).trim().slice(0, 64) : null,
          isDefault: Boolean(rawPack?.isDefault),
          notes: rawPack?.notes ? String(rawPack.notes).trim().slice(0, 255) : null
        });
      }
    }

    let resolvedPackName = data.packName ? String(data.packName).trim().slice(0, 40) : null;
    let resolvedPackContent = null;
    let isDraftRequested = Boolean(data.isDraft);

    if (hasIncomingPacksArray && normalizedPacks.length > 0) {
      const confirmedPacks = normalizedPacks.filter((p) => p.packContent !== null && p.packContent > 0);
      const preferredPack =
        confirmedPacks.find((p) => p.isDefault) ||
        confirmedPacks[0] ||
        normalizedPacks.find((p) => p.isDefault) ||
        normalizedPacks[0];

      if (preferredPack) {
        resolvedPackName = preferredPack.packName.slice(0, 40);
        resolvedPackContent = preferredPack.packContent;
      }

      if (confirmedPacks.length === 0) {
        isDraftRequested = true;
        resolvedPackContent = null;
      } else if (!data.isDraft) {
        isDraftRequested = false;
      }
    } else {
      const rawPackContentEmpty =
        data.packContent === '' || data.packContent === null || data.packContent === undefined;
      isDraftRequested = Boolean(data.isDraft) || rawPackContentEmpty;
      resolvedPackContent = isDraftRequested ? null : parsePositiveDecimal(data.packContent);
      if (!isDraftRequested && resolvedPackContent === null) {
        return res.status(400).json({
          error: 'Informe o conteúdo da embalagem maior que zero ou salve como rascunho até confirmar.'
        });
      }
    }

    const unitsPerPack =
      data.unitsPerPack === '' || data.unitsPerPack === null || data.unitsPerPack === undefined
        ? 1
        : parsePositiveDecimal(data.unitsPerPack);

    if (unitsPerPack === null) {
      return res.status(400).json({ error: 'Informe uma quantidade para contagem maior que zero.' });
    }

    const requestedStock = parseNonNegativeDecimal(data.currentStock);
    const minStock = parseNonNegativeDecimal(data.minStock);
    const averageCost = parseNonNegativeDecimal(data.avgCost);
    const alcoholAbv =
      data.alcoholAbv === '' || data.alcoholAbv === null || data.alcoholAbv === undefined
        ? null
        : parseNonNegativeDecimal(data.alcoholAbv);

    if (requestedStock === null || minStock === null || averageCost === null) {
      return res.status(400).json({ error: 'Saldo, estoque mínimo e custo médio não podem ser negativos.' });
    }
    if (alcoholAbv !== null && alcoholAbv > 100) {
      return res.status(400).json({ error: 'Teor alcoólico (ABV %) deve estar entre 0 e 100.' });
    }

    let existingItem = null;
    if (data.id) {
      existingItem = await prisma.inventoryItem.findFirst({
        where: { id: String(data.id), unitId },
        select: {
          id: true,
          name: true,
          measureUnit: true,
          baseUnit: true,
          currentStock: true,
          reservedStock: true,
          averageCost: true,
          imageBase64: true,
          isActive: true
        }
      });
      if (!existingItem) {
        return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
      }
    }

    const previousStock = existingItem ? roundQty(parseFloat(existingItem.currentStock || 0)) : 0;
    const reservedStock = existingItem ? roundQty(Math.max(0, parseFloat(existingItem.reservedStock || 0))) : 0;
    const previousAvgCost = existingItem ? roundQty(parseFloat(existingItem.averageCost || 0)) : 0;
    const currentStock = existingItem && !canAdjustBalance
      ? previousStock
      : (existingItem ? requestedStock : (canAdjustBalance && !isDraftRequested ? requestedStock : 0));

    if (existingItem && !canAdjustBalance && roundQty(requestedStock - previousStock) !== 0) {
      return res.status(403).json({
        error: 'Apenas Gerência ou DEV podem ajustar saldo manualmente. Use recebimento de NF-e ou solicite contagem física.'
      });
    }

    if (existingItem && currentStock + 0.0001 < reservedStock) {
      return res.status(409).json({
        error: `Não é possível reduzir o saldo físico abaixo da quantidade reservada em pedidos na fila (${reservedStock} ${existingItem.measureUnit}).`
      });
    }

    imageSync = await syncImageField({
      incoming: data.imageBase64,
      existing: existingItem?.imageBase64 || null,
      unitId,
      folder: 'stock'
    });

    const savedId = await prisma.$transaction(async (tx) => {
      let supplierId = null;
      if (data.supplier && String(data.supplier).trim() !== '') {
        const supplierRecord = await resolveOrCreateSupplier(tx, unitId, data.supplier);
        supplierId = supplierRecord.id;
      }

      const measureUnit = String(data.unit || existingItem?.measureUnit || 'UN').trim().slice(0, 20) || 'UN';
      const baseUnit = inferBaseUnit(data.baseUnit || existingItem?.baseUnit, measureUnit);
      const isPreparedItem = Boolean(data.isPreparedItem);
      const openedShelfLifeDays = parseOptionalShelfLifeDays(data.openedShelfLifeDays);

      const payload = {
        unitId,
        sku: data.sku ? String(data.sku).trim().toUpperCase().slice(0, 40) : null,
        name: cleanName,
        brand: data.brand ? String(data.brand).trim().slice(0, 80) : null,
        variant: data.variant ? String(data.variant).trim().slice(0, 80) : null,
        category: data.category ? String(data.category).trim().slice(0, 60) : null,
        family: data.family ? String(data.family).trim().slice(0, 80) : null,
        measureUnit,
        baseUnit,
        packName: resolvedPackName,
        unitsPerPack,
        packContent: resolvedPackContent,
        isDraft: isDraftRequested,
        currentStock,
        minStock,
        averageCost,
        barcode: data.barcode ? String(data.barcode).trim().slice(0, 64) : null,
        catalogStatus: normalizeCatalogStatus(data.catalogStatus),
        originTag: data.originTag ? String(data.originTag).trim().slice(0, 60) : null,
        notes: data.notes ? String(data.notes).trim().slice(0, 1000) : null,
        isPreparedItem,
        requiresValidityLabel: Boolean(data.requiresValidityLabel || isPreparedItem || openedShelfLifeDays),
        openedShelfLifeDays,
        storageCondition: data.storageCondition ? String(data.storageCondition).trim().slice(0, 80) : null,
        alcoholAbv,
        imageBase64: imageSync.value,
        supplierId
      };

      let savedRecord;

      if (existingItem) {
        const stockDiff = roundQty(currentStock - previousStock);

        savedRecord = await tx.inventoryItem.update({
          where: { id: existingItem.id },
          data: payload
        });

        if (stockDiff !== 0) {
          await tx.stockMovement.create({
            data: {
              inventoryItemId: savedRecord.id,
              actorId,
              kind: 'ADJUSTMENT',
              quantity: Math.abs(stockDiff),
              unitCost: averageCost,
              reason: stockDiff > 0 ? 'Ajuste Manual na Edição (+)' : 'Ajuste Manual na Edição (-)',
              notes: `Saldo alterado de ${previousStock} para ${currentStock} ${measureUnit}`
            }
          });

          await tx.auditEvent.create({
            data: {
              unitId,
              actorId,
              action: 'STOCK_ITEM_STOCK_ADJUSTED',
              entityType: 'InventoryItem',
              entityId: savedRecord.id,
              details: {
                itemName: cleanName,
                previousStock,
                nextStock: currentStock,
                difference: stockDiff,
                unit: measureUnit
              }
            }
          });
        } else if (Math.abs(averageCost - previousAvgCost) > 0.0001) {
          await tx.auditEvent.create({
            data: {
              unitId,
              actorId,
              action: 'STOCK_ITEM_COST_ADJUSTED',
              entityType: 'InventoryItem',
              entityId: savedRecord.id,
              details: {
                itemName: cleanName,
                previousAverageCost: previousAvgCost,
                nextAverageCost: averageCost,
                unit: measureUnit
              }
            }
          });
        }
      } else {
        savedRecord = await tx.inventoryItem.create({
          data: {
            ...payload,
            ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {})
          }
        });

        if (currentStock > 0) {
          await tx.stockMovement.create({
            data: {
              inventoryItemId: savedRecord.id,
              actorId,
              kind: 'ADJUSTMENT',
              quantity: currentStock,
              unitCost: averageCost,
              reason: 'Balanço Inicial de Cadastro'
            }
          });
        }

        await tx.auditEvent.create({
          data: {
            unitId,
            actorId,
            action: 'STOCK_ITEM_CREATED',
            entityType: 'InventoryItem',
            entityId: savedRecord.id,
            details: {
              itemName: cleanName,
              brand: payload.brand,
              variant: payload.variant,
              initialStock: currentStock,
              unit: measureUnit,
              baseUnit,
              isDraft: isDraftRequested,
              averageCost
            }
          }
        });
      }

      if (hasIncomingPacksArray) {
        const existingPacks = await tx.inventoryItemPack.findMany({
          where: { inventoryItemId: savedRecord.id, isActive: true }
        });
        const existingPackIds = new Set(existingPacks.map((p) => p.id));
        const keptPackIds = new Set();

        let defaultAssigned = false;

        for (const pack of normalizedPacks) {
          const makeDefault = !defaultAssigned && pack.isDefault;
          if (makeDefault) defaultAssigned = true;

          if (pack.id && existingPackIds.has(pack.id)) {
            keptPackIds.add(pack.id);
            await tx.inventoryItemPack.update({
              where: { id: pack.id },
              data: {
                packName: pack.packName,
                packContent: pack.packContent,
                barcode: pack.barcode,
                isDefault: makeDefault,
                notes: pack.notes,
                isActive: true
              }
            });
          } else {
            const createdPack = await tx.inventoryItemPack.create({
              data: {
                inventoryItemId: savedRecord.id,
                packName: pack.packName,
                packContent: pack.packContent,
                barcode: pack.barcode,
                isDefault: makeDefault,
                notes: pack.notes,
                isActive: true
              }
            });
            keptPackIds.add(createdPack.id);
          }
        }

        for (const oldPack of existingPacks) {
          if (!keptPackIds.has(oldPack.id)) {
            await tx.inventoryItemPack.update({
              where: { id: oldPack.id },
              data: { isActive: false, isDefault: false }
            });
          }
        }

        if (!defaultAssigned && keptPackIds.size > 0) {
          const firstActivePack = await tx.inventoryItemPack.findFirst({
            where: { inventoryItemId: savedRecord.id, isActive: true },
            orderBy: { createdAt: 'asc' }
          });
          if (firstActivePack) {
            await tx.inventoryItemPack.update({
              where: { id: firstActivePack.id },
              data: { isDefault: true }
            });
          }
        }
      } else if (!existingItem && resolvedPackName) {
        await tx.inventoryItemPack.create({
          data: {
            inventoryItemId: savedRecord.id,
            packName: resolvedPackName,
            packContent: resolvedPackContent,
            barcode: payload.barcode,
            isDefault: true,
            isActive: true
          }
        });
      }

      if (Array.isArray(data.pendings)) {
        const existingPendings = await tx.inventoryItemPending.findMany({
          where: { inventoryItemId: savedRecord.id }
        });
        const existingById = new Map(existingPendings.map((p) => [p.id, p]));
        const openByReason = new Map(
          existingPendings.filter((p) => !p.isResolved).map((p) => [p.reason, p])
        );
        const keptOpenReasons = new Set();

        for (const rawPending of data.pendings) {
          const reason = normalizePendingReason(rawPending?.reason);
          if (!reason) continue;

          const note = rawPending?.note ? String(rawPending.note).trim().slice(0, 255) : null;
          const origin = rawPending?.origin ? String(rawPending.origin).trim().slice(0, 120) : null;
          const wantsResolved = Boolean(rawPending?.isResolved);

          if (!wantsResolved) keptOpenReasons.add(reason);

          const existingMatch =
            (rawPending?.id && existingById.get(String(rawPending.id))) ||
            (!wantsResolved ? openByReason.get(reason) : null);

          if (existingMatch) {
            const becameResolved = !existingMatch.isResolved && wantsResolved;
            const becameReopened = existingMatch.isResolved && !wantsResolved;

            await tx.inventoryItemPending.update({
              where: { id: existingMatch.id },
              data: {
                note,
                origin,
                isResolved: wantsResolved,
                ...(becameResolved ? { resolvedAt: new Date(), resolvedById: actorId } : {}),
                ...(becameReopened ? { resolvedAt: null, resolvedById: null } : {})
              }
            });
          } else {
            await tx.inventoryItemPending.create({
              data: {
                inventoryItemId: savedRecord.id,
                reason,
                note,
                origin,
                isResolved: wantsResolved,
                resolvedAt: wantsResolved ? new Date() : null,
                resolvedById: wantsResolved ? actorId : null,
                createdById: actorId
              }
            });
          }
        }

        for (const [reason, openRec] of openByReason.entries()) {
          if (!keptOpenReasons.has(reason)) {
            await tx.inventoryItemPending.update({
              where: { id: openRec.id },
              data: {
                isResolved: true,
                resolvedAt: new Date(),
                resolvedById: actorId
              }
            });
          }
        }
      }

      return savedRecord.id;
    });

    await deleteMediaKey(imageSync.oldKeyToDelete);

    const hydrated = await prisma.inventoryItem.findUnique({
      where: { id: savedId },
      include: INVENTORY_ITEM_FULL_INCLUDE
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(200).json({
      success: true,
      item: hydrated ? formatInventoryItemPayload(hydrated) : { id: savedId }
    });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.code === 'P2002' && req.body?.idempotencyKey && !req.body?.id) {
      const existingByKey = await prisma.inventoryItem.findFirst({
        where: {
          unitId: req.user.unitId,
          idempotencyKey: String(req.body.idempotencyKey).trim().slice(0, 80)
        },
        include: INVENTORY_ITEM_FULL_INCLUDE
      });
      if (existingByKey) {
        return res.status(200).json({
          success: true,
          deduplicated: true,
          item: formatInventoryItemPayload(existingByKey)
        });
      }
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar item no estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar item no estoque.' });
  }
};

export const addInventoryPack = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const { packName, packContent, barcode, isDefault = false, notes, pendingNote, pendingOrigin } = req.body || {};

    const cleanPackName = String(packName || '').trim().slice(0, 60);
    if (!cleanPackName) {
      return res.status(400).json({ error: 'Informe o nome da embalagem de compra.' });
    }

    const rawContentEmpty = packContent === '' || packContent === null || packContent === undefined;
    const parsedContent = rawContentEmpty ? null : parsePositiveDecimal(packContent);
    if (!rawContentEmpty && parsedContent === null) {
      return res.status(400).json({ error: 'O conteúdo da embalagem deve ser maior que zero ou ficar vazio.' });
    }

    const item = await prisma.inventoryItem.findFirst({
      where: { id, unitId },
      include: { packRecords: { where: { isActive: true } } }
    });
    if (!item) {
      return res.status(404).json({ error: 'Insumo não encontrado nesta unidade.' });
    }

    const createdPack = await prisma.$transaction(async (tx) => {
      const shouldBeDefault = Boolean(isDefault) || (item.packRecords.length === 0 && parsedContent !== null);

      if (shouldBeDefault) {
        await tx.inventoryItemPack.updateMany({
          where: { inventoryItemId: item.id, isActive: true },
          data: { isDefault: false }
        });
      }

      const pack = await tx.inventoryItemPack.create({
        data: {
          inventoryItemId: item.id,
          packName: cleanPackName,
          packContent: parsedContent,
          barcode: barcode ? String(barcode).trim().slice(0, 64) : null,
          isDefault: shouldBeDefault,
          notes: notes ? String(notes).trim().slice(0, 255) : null,
          isActive: true
        }
      });

      if (parsedContent !== null && (shouldBeDefault || item.packContent === null || item.isDraft)) {
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: {
            packName: cleanPackName.slice(0, 40),
            packContent: parsedContent,
            isDraft: false
          }
        });
      }

      if (parsedContent === null) {
        const existingPending = await tx.inventoryItemPending.findFirst({
          where: { inventoryItemId: item.id, reason: 'PACK_UNIT_TO_CONFIRM', isResolved: false }
        });
        if (!existingPending) {
          await tx.inventoryItemPending.create({
            data: {
              inventoryItemId: item.id,
              reason: 'PACK_UNIT_TO_CONFIRM',
              note: pendingNote
                ? String(pendingNote).trim().slice(0, 255)
                : `Confirmar conteúdo da embalagem "${cleanPackName}"`,
              origin: pendingOrigin ? String(pendingOrigin).trim().slice(0, 120) : null,
              isResolved: false,
              createdById: actorId
            }
          });
        }
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_ITEM_PACK_ADDED',
          entityType: 'InventoryItemPack',
          entityId: pack.id,
          details: {
            inventoryItemId: item.id,
            itemName: item.name,
            packName: cleanPackName,
            packContent: parsedContent
          }
        }
      });

      return pack;
    });

    const hydrated = await prisma.inventoryItem.findUnique({
      where: { id: item.id },
      include: INVENTORY_ITEM_FULL_INCLUDE
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(201).json({
      success: true,
      pack: formatPackRecord(createdPack),
      item: hydrated ? formatInventoryItemPayload(hydrated) : null
    });
  } catch (error) {
    console.error('Erro ao adicionar embalagem ao insumo:', error);
    return res.status(500).json({ error: 'Erro interno ao adicionar embalagem ao insumo.' });
  }
};

export const addInventoryPending = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;
    const { reason: rawReason, note, origin } = req.body || {};

    const reason = normalizePendingReason(rawReason);
    if (!reason) {
      return res.status(400).json({ error: 'Motivo de pendência inválido.' });
    }

    const item = await prisma.inventoryItem.findFirst({
      where: { id, unitId },
      select: { id: true, name: true }
    });
    if (!item) {
      return res.status(404).json({ error: 'Insumo não encontrado nesta unidade.' });
    }

    const existingOpen = await prisma.inventoryItemPending.findFirst({
      where: { inventoryItemId: item.id, reason, isResolved: false }
    });

    const record = existingOpen
      ? await prisma.inventoryItemPending.update({
          where: { id: existingOpen.id },
          data: {
            note: note ? String(note).trim().slice(0, 255) : existingOpen.note,
            origin: origin ? String(origin).trim().slice(0, 120) : existingOpen.origin
          }
        })
      : await prisma.inventoryItemPending.create({
          data: {
            inventoryItemId: item.id,
            reason,
            note: note ? String(note).trim().slice(0, 255) : null,
            origin: origin ? String(origin).trim().slice(0, 120) : null,
            isResolved: false,
            createdById: actorId
          }
        });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(existingOpen ? 200 : 201).json({ success: true, pending: record });
  } catch (error) {
    console.error('Erro ao registrar pendência no insumo:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar pendência.' });
  }
};

export const updateInventoryPending = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id, pendingId } = req.params;
    const { note, origin, isResolved } = req.body || {};

    const existing = await prisma.inventoryItemPending.findFirst({
      where: {
        id: pendingId,
        inventoryItemId: id,
        inventoryItem: { unitId }
      }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Pendência não encontrada.' });
    }

    const nextResolved = isResolved !== undefined ? Boolean(isResolved) : existing.isResolved;
    const becameResolved = !existing.isResolved && nextResolved;
    const becameReopened = existing.isResolved && !nextResolved;

    const updated = await prisma.inventoryItemPending.update({
      where: { id: existing.id },
      data: {
        ...(note !== undefined ? { note: String(note || '').trim().slice(0, 255) || null } : {}),
        ...(origin !== undefined ? { origin: String(origin || '').trim().slice(0, 120) || null } : {}),
        isResolved: nextResolved,
        ...(becameResolved ? { resolvedAt: new Date(), resolvedById: actorId } : {}),
        ...(becameReopened ? { resolvedAt: null, resolvedById: null } : {})
      }
    });

    await prisma.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: becameResolved ? 'STOCK_PENDING_RESOLVED' : 'STOCK_PENDING_UPDATED',
        entityType: 'InventoryItemPending',
        entityId: updated.id,
        details: {
          inventoryItemId: id,
          reason: updated.reason,
          isResolved: updated.isResolved
        }
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true, pending: updated });
  } catch (error) {
    console.error('Erro ao atualizar pendência do insumo:', error);
    return res.status(500).json({ error: 'Erro interno ao atualizar pendência.' });
  }
};

export const deactivateInventoryItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.inventoryItem.findFirst({
      where: { id, unitId, isActive: true },
      select: { id: true, name: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.inventoryItem.updateMany({
        where: { id, unitId },
        data: { isActive: false, catalogStatus: 'INACTIVE' }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_ITEM_DEACTIVATED',
          entityType: 'InventoryItem',
          entityId: existing.id,
          details: { itemName: existing.name }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao inativar item:', error);
    return res.status(500).json({ error: 'Erro interno ao inativar item.' });
  }
};

export const reactivateInventoryItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.inventoryItem.findFirst({
      where: { id, unitId, isActive: false },
      select: { id: true, name: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item inativo não encontrado nesta unidade.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.inventoryItem.update({
        where: { id: existing.id },
        data: { isActive: true, catalogStatus: 'ACTIVE' }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'STOCK_ITEM_REACTIVATED',
          entityType: 'InventoryItem',
          entityId: existing.id,
          details: { itemName: existing.name }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao reativar item:', error);
    return res.status(500).json({ error: 'Erro interno ao reativar item.' });
  }
};
