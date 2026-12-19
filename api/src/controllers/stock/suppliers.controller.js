import prisma from '../../config/db.js';
import {
  parseNonNegativeDecimal,
  parseOptionalPositiveInt
} from './stock.helpers.js';

export const getSuppliers = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const suppliers = await prisma.supplier.findMany({
      where: { unitId, isActive: true },
      orderBy: { name: 'asc' }
    });
    return res.json(suppliers);
  } catch (error) {
    console.error('Erro ao buscar fornecedores:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar fornecedores.' });
  }
};

export const saveSupplier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const data = req.body || {};

    const cleanName = String(data.name || '').trim().slice(0, 120);
    if (!cleanName) return res.status(400).json({ error: 'O nome do fornecedor é obrigatório.' });

    const minOrderValue =
      data.minOrderValue === '' || data.minOrderValue === null || data.minOrderValue === undefined
        ? null
        : parseNonNegativeDecimal(data.minOrderValue);

    const payload = {
      unitId,
      name: cleanName,
      branchName: data.branchName ? String(data.branchName).trim().slice(0, 120) : null,
      taxId: data.taxId ? String(data.taxId).trim().slice(0, 40) : null,
      contactName: data.contactName ? String(data.contactName).trim().slice(0, 120) : null,
      whatsapp: data.whatsapp ? String(data.whatsapp).trim().slice(0, 32) : null,
      email: data.email ? String(data.email).trim().slice(0, 180) : null,
      paymentTerms: data.paymentTerms ? String(data.paymentTerms).trim().slice(0, 120) : null,
      minOrderValue,
      leadTimeDays: parseOptionalPositiveInt(data.leadTimeDays),
      pickupAddress: data.pickupAddress ? String(data.pickupAddress).trim().slice(0, 255) : null,
      notes: data.notes ? String(data.notes).trim().slice(0, 1000) : null
    };

    if (data.id) {
      const existing = await prisma.supplier.findFirst({
        where: { id: String(data.id), unitId }
      });
      if (!existing) {
        return res.status(404).json({ error: 'Fornecedor não encontrado nesta unidade.' });
      }
      const updated = await prisma.supplier.update({
        where: { id: existing.id },
        data: payload
      });
      return res.json(updated);
    }

    const supplier = await prisma.supplier.create({ data: payload });
    return res.status(201).json(supplier);
  } catch (error) {
    console.error('Erro ao salvar fornecedor:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar fornecedor.' });
  }
};
