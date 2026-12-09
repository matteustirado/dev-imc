import prisma from '../config/db.js';

// ==========================================
// FORNECEDORES (Supplier)
// ==========================================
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

    if (!name) return res.status(400).json({ error: 'O nome do fornecedor é obrigatório.' });

    const supplier = await prisma.supplier.create({
      data: { unitId, name, taxId }
    });
    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Erro ao criar fornecedor:', error);
    return res.status(500).json({ error: 'Erro interno ao criar fornecedor.' });
  }
};

// ==========================================
// INVENTÁRIO (InventoryItem)
// ==========================================
export const getInventoryItems = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const items = await prisma.inventoryItem.findMany({
      where: { unitId, isActive: true },
      include: { supplier: true }, // Traz os dados do fornecedor atrelado
      orderBy: { name: 'asc' }
    });
    return res.json(items);
  } catch (error) {
    console.error('Erro ao buscar itens de estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar estoque.' });
  }
};

export const saveInventoryItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const data = req.body;

    // Se fornecedor foi digitado mas não tiver ID, ou se a string veio do frontend
    // Vamos buscar ou criar o fornecedor silenciosamente para garantir a amarração relacional.
    let supplierId = null;
    if (data.supplier && data.supplier.trim() !== '') {
      let existingSupplier = await prisma.supplier.findFirst({
        where: { unitId, name: data.supplier.trim() }
      });
      
      if (!existingSupplier) {
        existingSupplier = await prisma.supplier.create({
          data: { unitId, name: data.supplier.trim() }
        });
      }
      supplierId = existingSupplier.id;
    }

    const payload = {
      unitId,
      name: data.name,
      category: data.category,
      measureUnit: data.unit,
      packName: data.packName,
      unitsPerPack: parseFloat(data.unitsPerPack) || 1,
      currentStock: parseFloat(data.currentStock) || 0,
      minStock: parseFloat(data.minStock) || 0,
      averageCost: parseFloat(data.avgCost) || 0,
      barcode: data.barcode || null,
      imageBase64: data.imageBase64 || null,
      supplierId: supplierId
    };

    let item;
    // Se o frontend mandar ID, é uma edição. Se não, é criação.
    if (data.id) {
      item = await prisma.inventoryItem.update({
        where: { id: data.id },
        data: payload
      });
    } else {
      item = await prisma.inventoryItem.create({
        data: payload
      });

      // Registro de Movimento Inicial de Estoque caso comece maior que zero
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

    return res.status(200).json({ success: true, item });
  } catch (error) {
    console.error('Erro ao salvar item no estoque:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar item no estoque.' });
  }
};

export const deactivateInventoryItem = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Soft delete para não quebrar notas fiscais e relatórios passados
    await prisma.inventoryItem.update({
      where: { id },
      data: { isActive: false }
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao deletar item:', error);
    return res.status(500).json({ error: 'Erro interno ao deletar item.' });
  }
};

// ==========================================
// CONTAGEM E AJUSTE FÍSICO (Balanço cego)
// ==========================================
export const adjustStockCounts = async (req, res) => {
  try {
    const actorId = req.user.id;
    const { counts } = req.body; // Vem no formato { 'uuid-do-item': { packs: 2, units: 1 }, ... }

    // Transação para não corromper balanços pela metade
    await prisma.$transaction(async (tx) => {
      for (const [itemId, countData] of Object.entries(counts)) {
        const item = await tx.inventoryItem.findUnique({ where: { id: itemId } });
        if (!item) continue;

        const totalCounted = (parseFloat(countData.packs) * parseFloat(item.unitsPerPack)) + parseFloat(countData.units);
        const difference = totalCounted - parseFloat(item.currentStock);

        if (difference !== 0) {
          // Atualiza saldo final
          await tx.inventoryItem.update({
            where: { id: itemId },
            data: { currentStock: totalCounted }
          });

          // Gera rastro de auditoria
          await tx.stockMovement.create({
            data: {
              inventoryItemId: itemId,
              actorId: actorId,
              kind: difference > 0 ? 'RECEIPT' : 'LOSS',
              quantity: Math.abs(difference),
              reason: 'Ajuste de Balanço / Contagem Física'
            }
          });
        }
      }
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao salvar contagem:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar contagem física.' });
  }
};