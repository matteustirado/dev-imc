import prisma from '../config/db.js';
import { syncImageField, deleteMediaKey } from '../services/storage.service.js';

export const getSuppliers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const suppliers = await prisma.supplier.findMany({
      where: { unitId },
      orderBy: { name: 'asc' }
    });
    return res.json(suppliers);
  } catch (error) {
    console.error('Erro ao buscar fornecedores:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar fornecedores.' });
  }
};

export const createSupplier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { name, taxId } = req.body;

    const cleanName = String(name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'O nome do fornecedor é obrigatório.' });

    const supplier = await prisma.supplier.create({
      data: {
        unitId,
        name: cleanName,
        taxId: taxId ? String(taxId).trim() : null
      }
    });
    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Erro ao criar fornecedor:', error);
    return res.status(500).json({ error: 'Erro interno ao criar fornecedor.' });
  }
};

export const getInventoryItems = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const items = await prisma.inventoryItem.findMany({
      where: { unitId, isActive: true },
      include: { supplier: true },
      orderBy: { name: 'asc' }
    });
    return res.json(items);
  } catch (error) {
    console.error('Erro ao buscar itens de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar estoque.' });
  }
};

export const saveInventoryItem = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const data = req.body || {};

    const cleanName = String(data.name || '').trim();
    if (!cleanName) {
      return res.status(400).json({ error: 'O nome do item de estoque é obrigatório.' });
    }

    let existingItem = null;
    if (data.id) {
      existingItem = await prisma.inventoryItem.findFirst({
        where: { id: String(data.id), unitId },
        select: { id: true, imageBase64: true }
      });
      if (!existingItem) {
        return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
      }
    }

    let supplierId = null;
    if (data.supplier && String(data.supplier).trim() !== '') {
      const cleanSupplier = String(data.supplier).trim();
      let existingSupplier = await prisma.supplier.findFirst({
        where: { unitId, name: cleanSupplier }
      });

      if (!existingSupplier) {
        existingSupplier = await prisma.supplier.create({
          data: { unitId, name: cleanSupplier }
        });
      }
      supplierId = existingSupplier.id;
    }

    imageSync = await syncImageField({
      incoming: data.imageBase64,
      existing: existingItem?.imageBase64 || null,
      unitId,
      folder: 'stock'
    });

    const payload = {
      unitId,
      name: cleanName,
      category: data.category,
      measureUnit: data.unit,
      packName: data.packName,
      unitsPerPack: parseFloat(data.unitsPerPack) || 1,
      currentStock: parseFloat(data.currentStock) || 0,
      minStock: parseFloat(data.minStock) || 0,
      averageCost: parseFloat(data.avgCost) || 0,
      barcode: data.barcode ? String(data.barcode).trim() : null,
      imageBase64: imageSync.value,
      supplierId
    };

    let item;
    if (existingItem) {
      item = await prisma.inventoryItem.update({
        where: { id: existingItem.id },
        data: payload
      });
    } else {
      item = await prisma.inventoryItem.create({
        data: payload
      });

      if (payload.currentStock > 0) {
        await prisma.stockMovement.create({
          data: {
            inventoryItemId: item.id,
            actorId: req.user.id,
            kind: 'ADJUSTMENT',
            quantity: payload.currentStock,
            unitCost: payload.averageCost,
            reason: 'Balanço Inicial de Cadastro'
          }
        });
      }
    }

    await deleteMediaKey(imageSync.oldKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.status(200).json({ success: true, item });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar item no estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar item no estoque.' });
  }
};

export const deactivateInventoryItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.inventoryItem.findFirst({
      where: { id, unitId, isActive: true },
      select: { id: true }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item de estoque não encontrado nesta unidade.' });
    }

    await prisma.inventoryItem.updateMany({
      where: { id, unitId },
      data: { isActive: false }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao deletar item:', error);
    return res.status(500).json({ error: 'Erro interno ao deletar item.' });
  }
};

export const adjustStockCounts = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { counts } = req.body || {};

    if (!counts || typeof counts !== 'object') {
      return res.status(400).json({ error: 'Informe os dados de contagem.' });
    }

    await prisma.$transaction(async (tx) => {
      for (const [itemId, countData] of Object.entries(counts)) {
        const item = await tx.inventoryItem.findFirst({
          where: { id: itemId, unitId, isActive: true }
        });
        if (!item) continue;

        const packs = parseFloat(countData?.packs) || 0;
        const units = parseFloat(countData?.units) || 0;
        const totalCounted = (packs * parseFloat(item.unitsPerPack)) + units;
        const difference = totalCounted - parseFloat(item.currentStock);

        if (difference !== 0) {
          await tx.inventoryItem.update({
            where: { id: item.id },
            data: { currentStock: totalCounted }
          });

          await tx.stockMovement.create({
            data: {
              inventoryItemId: item.id,
              actorId,
              kind: difference > 0 ? 'RECEIPT' : 'LOSS',
              quantity: Math.abs(difference),
              reason: 'Ajuste de Balanço / Contagem Física'
            }
          });
        }
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('stock_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao salvar contagem:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar contagem física.' });
  }
};