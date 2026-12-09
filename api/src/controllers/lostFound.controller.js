import prisma from '../config/db.js';
import {
  syncImageField,
  extractMediaKey,
  deleteMediaKey
} from '../services/storage.service.js';

function formatDateOnly(dateValue) {
  if (!dateValue) return '';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function parseDateOnly(rawDate) {
  if (!rawDate) return new Date();
  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = new Date(`${str}T00:00:00.000Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function formatLostFoundItem(item) {
  return {
    id: item.id,
    type: item.type === 'DOCUMENT' ? 'document' : 'object',
    status: item.status === 'RETURNED' ? 'returned' : 'stored',
    docType: item.documentType || 'RG',
    docName: item.documentHolder || '',
    docNumber: item.documentReference || '',
    objName: item.objectName || '',
    objColor: item.objectColor || '',
    dateFound: formatDateOnly(item.foundOn),
    foundBy: item.foundBy || '',
    imageBase64: item.imageBase64 || null,
    returnedAt: item.returnedAt ? item.returnedAt.toISOString() : null,
    registeredByName: item.registeredBy?.name || ''
  };
}

export const getLostFoundItems = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const items = await prisma.lostFoundItem.findMany({
      where: { unitId },
      include: {
        registeredBy: {
          select: { id: true, name: true }
        }
      },
      orderBy: [
        { status: 'asc' },
        { foundOn: 'desc' },
        { id: 'desc' }
      ]
    });

    return res.json(items.map(formatLostFoundItem));
  } catch (error) {
    console.error('Erro ao listar achados e perdidos:', error);
    return res.status(500).json({ error: 'Erro interno ao listar achados e perdidos.' });
  }
};

export const saveLostFoundItem = async (req, res) => {
  let imageSync = null;

  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const data = req.body || {};

    const isDoc = data.type === 'document' || data.type === 'DOCUMENT';
    const itemType = isDoc ? 'DOCUMENT' : 'OBJECT';

    if (isDoc) {
      if (!String(data.docName || '').trim() || !String(data.docType || '').trim()) {
        return res.status(400).json({ error: 'Tipo de documento e nome impresso são obrigatórios.' });
      }
    } else {
      if (!String(data.objName || '').trim() || !String(data.objColor || '').trim()) {
        return res.status(400).json({ error: 'Nome do objeto e cor predominante são obrigatórios.' });
      }
    }

    let existing = null;
    if (data.id) {
      existing = await prisma.lostFoundItem.findFirst({
        where: { id: data.id, unitId }
      });

      if (!existing) {
        return res.status(404).json({ error: 'Registro não encontrado nesta unidade.' });
      }
    }

    imageSync = await syncImageField({
      incoming: data.imageBase64,
      existing: existing?.imageBase64 || null,
      unitId,
      folder: 'lost-found'
    });

    const payload = {
      unitId,
      type: itemType,
      documentType: isDoc ? String(data.docType).trim() : null,
      documentHolder: isDoc ? String(data.docName).trim() : null,
      documentReference: isDoc ? (String(data.docNumber || '').trim() || null) : null,
      objectName: !isDoc ? String(data.objName).trim() : null,
      objectColor: !isDoc ? String(data.objColor).trim() : null,
      foundOn: parseDateOnly(data.dateFound),
      foundBy: String(data.foundBy || '').trim() || null,
      imageBase64: imageSync.value
    };

    let saved;

    if (existing) {
      saved = await prisma.lostFoundItem.update({
        where: { id: existing.id },
        data: payload,
        include: {
          registeredBy: { select: { id: true, name: true } }
        }
      });

      await prisma.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'LOST_FOUND_UPDATED',
          entityType: 'LostFoundItem',
          entityId: saved.id,
          details: { type: itemType }
        }
      });
    } else {
      saved = await prisma.lostFoundItem.create({
        data: {
          ...payload,
          registeredById: actorId,
          status: 'STORED'
        },
        include: {
          registeredBy: { select: { id: true, name: true } }
        }
      });

      await prisma.auditEvent.create({
        data: {
          unitId,
          actorId,
          action: 'LOST_FOUND_CREATED',
          entityType: 'LostFoundItem',
          entityId: saved.id,
          details: { type: itemType }
        }
      });
    }

    await deleteMediaKey(imageSync.oldKeyToDelete);

    const io = req.app.get('io');
    if (io) io.emit('lost_found_updated', { unitId });

    return res.status(existing ? 200 : 201).json({
      success: true,
      item: formatLostFoundItem(saved)
    });
  } catch (error) {
    if (imageSync?.uploadedKey) {
      await deleteMediaKey(imageSync.uploadedKey);
    }
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao salvar item em achados e perdidos:', error);
    return res.status(500).json({ error: 'Erro interno ao salvar item.' });
  }
};

export const markLostFoundReturned = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.lostFoundItem.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item não encontrado nesta unidade.' });
    }

    if (existing.status === 'RETURNED') {
      return res.status(409).json({ error: 'Este item já foi marcado como devolvido.' });
    }

    const now = new Date();

    const updated = await prisma.lostFoundItem.update({
      where: { id },
      data: {
        status: 'RETURNED',
        returnedAt: now
      },
      include: {
        registeredBy: { select: { id: true, name: true } }
      }
    });

    await prisma.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'LOST_FOUND_RETURNED',
        entityType: 'LostFoundItem',
        entityId: id
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('lost_found_updated', { unitId });

    return res.json({
      success: true,
      item: formatLostFoundItem(updated)
    });
  } catch (error) {
    console.error('Erro ao devolver item:', error);
    return res.status(500).json({ error: 'Erro interno ao registrar devolução.' });
  }
};

export const deleteLostFoundItem = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { id } = req.params;

    const existing = await prisma.lostFoundItem.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Item não encontrado nesta unidade.' });
    }

    const imageKeyToDelete = extractMediaKey(existing.imageBase64, unitId);

    await prisma.lostFoundItem.delete({ where: { id } });
    await deleteMediaKey(imageKeyToDelete);

    await prisma.auditEvent.create({
      data: {
        unitId,
        actorId,
        action: 'LOST_FOUND_DELETED',
        entityType: 'LostFoundItem',
        entityId: id,
        details: {
          type: existing.type,
          label: existing.type === 'DOCUMENT' ? existing.documentHolder : existing.objectName
        }
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('lost_found_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao excluir item de achados e perdidos:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir item.' });
  }
};