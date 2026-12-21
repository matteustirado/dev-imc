import { getCatalogStockLimits, SELLABLE_RECIPE_INCLUDE } from '../services/stockLedger.service.js';
import prisma from '../config/db.js';
import { isNfcTagProduct } from '../services/wristbandReplacement.service.js';
import { syncImageField, deleteMediaKey } from '../services/storage.service.js';

function parseMoney(raw, { required = false } = {}) {
  if (raw === null || raw === undefined || raw === '') {
    if (required) {
      throw { status: 400, message: 'Informe um preço válido.' };
    }
    return null;
  }
  const num = parseFloat(String(raw).replace(',', '.'));
  if (!Number.isFinite(num) || num < 0 || num > 1000000) {
    throw { status: 400, message: 'Valor monetário inválido.' };
  }
  return Number(num.toFixed(2));
}

export const getCatalog = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const [products, inventoryWithImages] = await Promise.all([
      prisma.product.findMany({
        where: { unitId, isActive: true },
        include: {
          category: true,
          recipeRecords: {
            where: { unitId, isActive: true, isDraft: false },
            orderBy: { id: 'asc' },
            take: 1,
            include: SELLABLE_RECIPE_INCLUDE
          },
          ingredients: {
            orderBy: { position: 'asc' }
          },
          productStockComponentRecords: {
            include: { inventoryItem: true }
          }
        },
        orderBy: { name: 'asc' }
      }),
      prisma.inventoryItem.findMany({
        where: {
          unitId,
          isActive: true,
          imageBase64: { not: null }
        },
        select: {
          name: true,
          imageBase64: true
        }
      })
    ]);

    const stockImageByName = new Map();
    for (const inv of inventoryWithImages) {
      const normalized = String(inv.name || '').trim().toLowerCase();
      if (normalized && inv.imageBase64 && !stockImageByName.has(normalized)) {
        stockImageByName.set(normalized, inv.imageBase64);
      }
    }

    const stockLimits = await getCatalogStockLimits(prisma, { unitId, products });
    const formattedProducts = products.map((p) => {
      const availableUnits = stockLimits.get(p.id) ?? null;
      const stockUnavailable = availableUnits === 0;
      const stockComponents = p.productStockComponentRecords.map((comp) => ({
        id: comp.id,
        inventoryItemId: comp.inventoryItemId,
        name: comp.inventoryItem?.name || '',
        unit: comp.inventoryItem?.measureUnit || 'UN',
        packName: comp.inventoryItem?.packName || '',
        unitsPerPack: comp.inventoryItem ? parseFloat(comp.inventoryItem.unitsPerPack) : 1,
        quantity: parseFloat(comp.quantity),
        imageBase64: comp.inventoryItem?.imageBase64 || null
      }));

      const ingredientNames = p.ingredients.map((ing) => ing.name);
      const ingredientImages = {};

      for (const ingName of ingredientNames) {
        const normalized = String(ingName || '').trim().toLowerCase();
        if (!normalized) continue;

        const linkedComp = stockComponents.find(
          (c) => c.imageBase64 && String(c.name || '').trim().toLowerCase() === normalized
        );
        const matchedImage = linkedComp?.imageBase64 || stockImageByName.get(normalized) || null;
        if (matchedImage) {
          ingredientImages[ingName] = matchedImage;
        }
      }

      const parsedPrice = p.price !== null && p.price !== undefined ? parseFloat(p.price) : null;
      const isDraft = Boolean(p.isDraft || (!p.isFree && parsedPrice === null));

      return {
        id: p.id,
        name: p.name,
        description: p.description,
        allergyAlert: p.allergyAlert,
        group: p.category?.group || 'Outros',
        category: p.category?.name || '',
        price: parsedPrice,
        vipPrice: p.vipPrice !== null && p.vipPrice !== undefined ? parseFloat(p.vipPrice) : null,
        costPrice: p.costPrice !== null && p.costPrice !== undefined ? parseFloat(p.costPrice) : null,
        isFree: Boolean(p.isFree),
        requiresNfcReplacement: isNfcTagProduct(p.name),
        isDraft,
        manualAvailable: Boolean(p.isAvailable),
        isAvailable: !isDraft && Boolean(p.isAvailable) && !stockUnavailable,
        stockUnavailable,
        availableUnits,
        isActive: p.isActive,
        imageBase64: p.imageBase64,
        kind: p.kind,
        fulfillmentStation: p.fulfillmentStation || 'NONE',
        preparationMethod: p.preparationMethod || '',
        ingredients: ingredientNames,
        ingredientImages,
        stockComponents,
        promotions: []
      };
    });

    return res.json(formattedProducts);
  } catch (error) {
    console.error('Erro ao buscar catálogo:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar cardápio.' });
  }
};

export const listCatalogCategories = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      where: { unitId: req.user.unitId, isActive: true },
      select: { group: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }]
    });
    return res.json(categories.map(({ group, name }) => ({ group: group || 'Outros', category: name })));
  } catch (error) {
    console.error('Erro ao buscar categorias do cardápio:', error);
    return res.status(500).json({ error: 'Não foi possível carregar as categorias.' });
  }
};

export const saveProduct = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const data = req.body || {};

    const requestedName = String(data.name || '').trim();
    const isNfcTag = isNfcTagProduct(requestedName);
    const cleanName = isNfcTag ? 'TAG NFC' : requestedName;
    if (!cleanName || cleanName.length > 120) {
      return res.status(400).json({ error: 'Informe um nome válido para o produto (até 120 caracteres).' });
    }

    const rawPriceEmpty = data.price === null || data.price === undefined || String(data.price).trim() === '';
    const price = rawPriceEmpty ? null : parseMoney(data.price, { required: false });
    const isFree = isNfcTag ? price === 0 : Boolean(data.isFree);
    const isDraft = Boolean(data.isDraft) || (!isFree && rawPriceEmpty);
    const vipPrice = isNfcTag ? null : parseMoney(data.vipPrice, { required: false });

    if (!isDraft && !isFree && (price === null || price <= 0)) {
      return res.status(400).json({
        error: 'Informe um preço maior que zero ou salve o produto como rascunho.'
      });
    }

    let existingProduct = null;
    if (data.id) {
      existingProduct = await prisma.product.findFirst({
        where: { id: String(data.id), unitId },
        select: { id: true, imageBase64: true, isDraft: true, isAvailable: true }
      });
      if (!existingProduct) {
        return res.status(404).json({ error: 'Produto não encontrado nesta unidade.' });
      }
    }

    const cleanCategory = String(data.category || '').trim().replace(/\s+/g, ' ').normalize('NFC');
    const cleanGroup = String(data.group || '').trim() || null;
    if (isNfcTag && (cleanGroup !== 'Adicionais' || !cleanCategory)) {
      return res.status(400).json({ error: 'Cadastre a TAG NFC no grupo Adicionais e escolha uma categoria.' });
    }
    if (isNfcTag && await prisma.product.findFirst({
      where: { unitId, name: 'TAG NFC', isActive: true, ...(data.id ? { id: { not: String(data.id) } } : {}) },
      select: { id: true }
    })) {
      return res.status(409).json({ error: 'Já existe uma TAG NFC neste cardápio. Edite o valor do item existente.' });
    }
    if (cleanCategory.length > 80 || cleanGroup?.length > 80 || /^todos$/i.test(cleanCategory) || /[\p{Cc}]/u.test(cleanCategory)) {
      return res.status(400).json({ error: 'Informe um nome válido para a categoria (até 80 caracteres).' });
    }

    const aggregatedComponents = new Map();
    if (Array.isArray(data.stockComponents)) {
      if (data.stockComponents.length > 50) {
        return res.status(400).json({ error: 'Limite máximo de 50 insumos por ficha técnica.' });
      }
      for (const comp of data.stockComponents) {
        const qty = parseFloat(String(comp?.quantity ?? '').replace(',', '.'));
        const invId = String(comp?.inventoryItemId || '').trim();
        if (invId && Number.isFinite(qty) && qty > 0 && qty <= 100000) {
          const prevQty = aggregatedComponents.get(invId) || 0;
          aggregatedComponents.set(invId, prevQty + qty);
        }
      }
    }

    let calculatedCostPrice = null;
    if (aggregatedComponents.size > 0) {
      const requestedInvIds = Array.from(aggregatedComponents.keys());
      const invItems = await prisma.inventoryItem.findMany({
        where: {
          id: { in: requestedInvIds },
          unitId,
          isActive: true
        },
        select: { id: true, averageCost: true }
      });

      if (invItems.length !== requestedInvIds.length) {
        return res.status(400).json({
          error: 'Um ou mais insumos da ficha técnica não pertencem a esta unidade ou estão inativos.'
        });
      }

      const costMap = new Map(invItems.map((i) => [i.id, parseFloat(i.averageCost) || 0]));
      let totalCost = 0;
      for (const [invId, qty] of aggregatedComponents.entries()) {
        totalCost += qty * (costMap.get(invId) || 0);
      }
      calculatedCostPrice = Number(totalCost.toFixed(2));
    }

    imageSync = await syncImageField({
      incoming: data.imageBase64,
      existing: existingProduct?.imageBase64 || null,
      unitId,
      folder: 'catalog'
    });

    const isAdditionalOrService = cleanGroup === 'Adicionais' || cleanGroup === 'Serviços';
    const allowedStations = ['NONE', 'SOFT', 'PREP'];
    const fulfillmentStation = isAdditionalOrService
      ? 'NONE'
      : (allowedStations.includes(data.fulfillmentStation) ? data.fulfillmentStation : 'SOFT');

    const preparationMethod =
      fulfillmentStation === 'PREP' && typeof data.preparationMethod === 'string' && data.preparationMethod.trim() !== ''
        ? data.preparationMethod.trim().slice(0, 4000)
        : null;

    const nextAvailable = isDraft
      ? false
      : data.isAvailable !== undefined
        ? Boolean(data.isAvailable)
        : (existingProduct ? (existingProduct.isDraft ? true : existingProduct.isAvailable) : true);

    const payload = {
      unitId,
      name: cleanName,
      description: data.description ? String(data.description).trim().slice(0, 1000) : null,
      price,
      vipPrice,
      costPrice: calculatedCostPrice,
      allergyAlert: data.allergyAlert ? String(data.allergyAlert).trim().slice(0, 300) : null,
      imageBase64: imageSync.value,
      kind: isAdditionalOrService ? 'ADDITIONAL' : 'MENU',
      fulfillmentStation,
      preparationMethod,
      isFree,
      isDraft,
      isAvailable: nextAvailable
    };

    let product;

    await prisma.$transaction(async (tx) => {
      let categoryRecord = null;
      if (cleanCategory) {
        const scope = { unitId, group: cleanGroup === 'Outros' ? null : cleanGroup, name: cleanCategory };
        categoryRecord = await tx.category.findFirst({
          where: { ...scope, isActive: true },
          orderBy: { id: 'asc' }
        }) || await tx.category.create({ data: scope });
      }
      payload.categoryId = categoryRecord?.id ?? null;

      if (data.id) {
        const updated = await tx.product.updateMany({
          where: { id: String(data.id), unitId },
          data: payload
        });
        if (updated.count !== 1) {
          throw { status: 404, message: 'Produto não encontrado nesta unidade.' };
        }
        product = await tx.product.findFirst({ where: { id: String(data.id), unitId } });
        await tx.productIngredient.deleteMany({ where: { productId: product.id } });
        await tx.productStockComponent.deleteMany({ where: { productId: product.id } });
      } else {
        product = await tx.product.create({
          data: payload
        });
      }

      if (Array.isArray(data.ingredients)) {
        const cleanIngredients = data.ingredients
          .map((ing) => String(ing || '').trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 40);

        for (let i = 0; i < cleanIngredients.length; i++) {
          await tx.productIngredient.create({
            data: {
              productId: product.id,
              name: cleanIngredients[i],
              position: i
            }
          });
        }
      }

      for (const [inventoryItemId, quantity] of aggregatedComponents.entries()) {
        await tx.productStockComponent.create({
          data: {
            productId: product.id,
            inventoryItemId,
            quantity
          }
        });
      }

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: data.id ? 'CATALOG_PRODUCT_UPDATED' : 'CATALOG_PRODUCT_CREATED',
          entityType: 'Product',
          entityId: product.id,
          details: { name: cleanName, price, vipPrice, isDraft, isAvailable: nextAvailable }
        }
      });
    });

    await deleteMediaKey(imageSync.oldKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('catalog_updated', { unitId });

    return res.status(200).json({ success: true, product });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar produto:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar produto no cardápio.' });
  }
};

export const toggleProductAvailability = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const product = await prisma.product.findFirst({
      where: { id, unitId, isActive: true }
    });
    if (!product) {
      return res.status(404).json({ error: 'Produto não encontrado nesta unidade.' });
    }

    const nextAvailable = !product.isAvailable;
    const hasValidPrice = product.price !== null && product.price !== undefined && parseFloat(product.price) > 0;

    if (nextAvailable && (product.isDraft || (!product.isFree && !hasValidPrice))) {
      return res.status(400).json({
        error: 'Produto em rascunho ou sem preço definido não pode ser disponibilizado no PDV. Edite o produto para definir o preço e finalizar o rascunho.'
      });
    }

    await prisma.product.updateMany({
      where: { id, unitId },
      data: { isAvailable: nextAvailable }
    });

    const io = req.app.get('io');
    if (io) io.emit('catalog_updated', { unitId });

    return res.json({ success: true, isAvailable: nextAvailable });
  } catch (error) {
    console.error('Erro ao alternar disponibilidade:', error);
    return res.status(500).json({ error: 'Erro interno ao alterar disponibilidade.' });
  }
};

export const deactivateProduct = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.product.findFirst({
      where: { id, unitId, isActive: true },
      select: { id: true, name: true }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Produto não encontrado nesta unidade.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.updateMany({
        where: { id, unitId },
        data: { isActive: false, isAvailable: false }
      });

      await tx.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'CATALOG_PRODUCT_DEACTIVATED',
          entityType: 'Product',
          entityId: existing.id,
          details: { name: existing.name }
        }
      });
    });

    const io = req.app.get('io');
    if (io) io.emit('catalog_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao excluir produto:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir produto.' });
  }
};
