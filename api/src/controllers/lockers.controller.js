import prisma from '../config/db.js';
import { claimAvailableLocker } from '../services/admissionClaims.service.js';
import { clearLockerHold, getActiveLockerHold, lockerClaimWhere } from '../services/lockerHold.service.js';

export const getLockerTiers = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const tiers = await prisma.lockerTier.findMany({
      where: { unitId },
      include: {
        _count: {
          select: { lockerRecords: true }
        }
      },
      orderBy: [{ price: 'asc' }, { name: 'asc' }]
    });

    const formatted = tiers.map((tier) => ({
      id: tier.id,
      name: tier.name,
      price: parseFloat(tier.price),
      width: tier.width,
      height: tier.height,
      depth: tier.depth,
      lockersCount: tier._count.lockerRecords
    }));

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao buscar medidas de armários:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar medidas de armários.' });
  }
};

export const saveLockerTier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id, name, price, width, height, depth } = req.body;

    const cleanName = String(name || '').trim().toUpperCase();
    if (!cleanName) {
      return res.status(400).json({ error: 'A sigla/nome da medida é obrigatória.' });
    }

    const payload = {
      unitId,
      name: cleanName,
      price: parseFloat(price) || 0,
      width: parseInt(width, 10) || 30,
      height: parseInt(height, 10) || 30,
      depth: parseInt(depth, 10) || 40
    };

    let tier;
    if (id && !String(id).startsWith('new_')) {
      const existing = await prisma.lockerTier.findFirst({
        where: { id, unitId }
      });

      if (!existing) {
        return res.status(404).json({ error: 'Medida não encontrada nesta unidade.' });
      }

      tier = await prisma.lockerTier.update({
        where: { id },
        data: payload
      });
    } else {
      tier = await prisma.lockerTier.create({
        data: payload
      });
    }

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.status(200).json({
      success: true,
      tier: {
        id: tier.id,
        name: tier.name,
        price: parseFloat(tier.price),
        width: tier.width,
        height: tier.height,
        depth: tier.depth
      }
    });
  } catch (error) {
    console.error('Erro ao salvar medida de armário:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Já existe uma medida cadastrada com esta sigla.' });
    }
    return res.status(500).json({ error: 'Erro interno ao salvar medida.' });
  }
};

export const deleteLockerTier = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const tier = await prisma.lockerTier.findFirst({
      where: { id, unitId },
      include: {
        _count: {
          select: { lockerRecords: true }
        }
      }
    });

    if (!tier) {
      return res.status(404).json({ error: 'Medida não encontrada.' });
    }

    if (tier._count.lockerRecords > 0) {
      return res.status(409).json({
        error: `Existem ${tier._count.lockerRecords} armários vinculados ao tamanho ${tier.name}. Altere ou remova esses armários antes de excluir a medida.`
      });
    }

    await prisma.lockerTier.delete({ where: { id } });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao excluir medida de armário:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir medida.' });
  }
};

export const getLockers = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const lockers = await prisma.locker.findMany({
      where: { unitId },
      include: {
        tier: true,
        checkIns: {
          where: { status: 'OPEN' },
          take: 1,
          select: {
            id: true,
            comandaCode: true,
            player: {
              select: {
                dcode: true,
                nickname: true
              }
            }
          }
        }
      },
      orderBy: [{ positionX: 'asc' }, { number: 'asc' }]
    });

    const sorted = lockers.sort((a, b) => {
      const posA = a.positionX ?? Number.MAX_SAFE_INTEGER;
      const posB = b.positionX ?? Number.MAX_SAFE_INTEGER;
      if (posA !== posB) return posA - posB;
      return (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0);
    });

    const now = new Date();
    const formatted = sorted.map((locker) => {
      const activeCheckIn = locker.checkIns[0] || null;
      return {
        id: locker.id,
        number: locker.number,
        tierId: locker.tierId,
        tierName: locker.tier?.name || '?',
        tierPrice: locker.tier ? parseFloat(locker.tier.price) : 0,
        positionX: locker.positionX,
        positionY: locker.positionY,
        status: locker.status,
        reservedUntil: getActiveLockerHold(locker, now),
        activeCheckInId: activeCheckIn?.id || null,
        clientCode: activeCheckIn?.comandaCode || null,
        playerDcode: activeCheckIn?.player?.dcode || null
      };
    });

    return res.json(formatted);
  } catch (error) {
    console.error('Erro ao buscar armários:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar armários.' });
  }
};

export const createLockersBatch = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { qty, tierId } = req.body;

    const quantity = parseInt(qty, 10);
    if (!quantity || quantity <= 0 || quantity > 200) {
      return res.status(400).json({ error: 'Informe uma quantidade válida entre 1 e 200.' });
    }

    const tier = await prisma.lockerTier.findFirst({
      where: { id: tierId, unitId }
    });

    if (!tier) {
      return res.status(404).json({ error: 'Medida selecionada não encontrada.' });
    }

    const existingLockers = await prisma.locker.findMany({
      where: { unitId },
      select: { number: true, positionX: true }
    });

    let maxNum = 0;
    let maxPos = 0;
    const usedNumbers = new Set();

    existingLockers.forEach((l) => {
      usedNumbers.add(l.number);
      const parsedNum = parseInt(l.number, 10);
      if (!Number.isNaN(parsedNum) && parsedNum > maxNum) maxNum = parsedNum;
      if (l.positionX !== null && l.positionX > maxPos) maxPos = l.positionX;
    });

    const recordsToCreate = [];
    let nextNum = maxNum + 1;

    for (let i = 0; i < quantity; i++) {
      while (usedNumbers.has(String(nextNum))) {
        nextNum += 1;
      }
      usedNumbers.add(String(nextNum));
      recordsToCreate.push({
        unitId,
        tierId: tier.id,
        number: String(nextNum),
        positionX: maxPos + i + 1,
        status: 'AVAILABLE'
      });
      nextNum += 1;
    }

    await prisma.locker.createMany({
      data: recordsToCreate
    });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.status(201).json({ success: true, createdCount: recordsToCreate.length });
  } catch (error) {
    console.error('Erro ao gerar armários em lote:', error);
    return res.status(500).json({ error: 'Erro interno ao gerar armários.' });
  }
};

export const updateLocker = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;
    const { number, tierId, status } = req.body;

    const existing = await prisma.locker.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Armário não encontrado.' });
    }

    const cleanNumber = String(number || '').trim();
    if (!cleanNumber) {
      return res.status(400).json({ error: 'O número do armário é obrigatório.' });
    }

    if (existing.status === 'IN_USE' && status && status !== 'IN_USE') {
      return res.status(409).json({
        error: 'Não é possível alterar o status de um armário ocupado. Realize a troca de armário ou o checkout primeiro.'
      });
    }

    const allowedStatuses = ['AVAILABLE', 'IN_USE', 'MAINTENANCE', 'LOST'];
    const finalStatus = status && allowedStatuses.includes(status) ? status : existing.status;

    const updated = await prisma.locker.updateMany({
      where: { id, unitId, status: existing.status, ...lockerClaimWhere({ now: new Date() }) },
      data: { number: cleanNumber, tierId: tierId || existing.tierId, status: finalStatus, ...clearLockerHold }
    });
    if (!updated.count) return res.status(409).json({ error: 'O armário mudou de estado ou está reservado.' });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao atualizar armário:', error);
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Já existe outro armário com este número.' });
    }
    return res.status(500).json({ error: 'Erro interno ao atualizar armário.' });
  }
};

export const deleteLocker = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const { id } = req.params;

    const existing = await prisma.locker.findFirst({
      where: { id, unitId }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Armário não encontrado.' });
    }

    if (existing.status === 'IN_USE') {
      return res.status(409).json({ error: 'Não é possível excluir um armário que está ocupado.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.checkIn.updateMany({
        where: { lockerId: id },
        data: { lockerId: null }
      });
      await tx.checkInEvent.updateMany({
        where: { lockerId: id },
        data: { lockerId: null }
      });
      const deletion = await tx.locker.deleteMany({
        where: { id, unitId, status: { not: 'IN_USE' }, ...lockerClaimWhere({ now: new Date() }) }
      });
      if (!deletion.count) throw { status: 409, message: 'O armário foi reservado ou ocupado.' };
    });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao excluir armário:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir armário.' });
  }
};

export const clearLockers = async (req, res) => {
  try {
    const unitId = req.user.unitId;

    const occupiedCount = await prisma.locker.count({
      where: { unitId, status: 'IN_USE' }
    });

    if (occupiedCount > 0) {
      return res.status(409).json({
        error: `Existem ${occupiedCount} armário(s) ocupado(s). Encerre ou transfira as comandas antes de limpar a malha.`
      });
    }

    await prisma.$transaction(async (tx) => {
      const unitLockers = await tx.locker.findMany({
        where: { unitId },
        select: { id: true }
      });
      const lockerIds = unitLockers.map((l) => l.id);

      if (lockerIds.length > 0) {
        await tx.checkIn.updateMany({
          where: { lockerId: { in: lockerIds } },
          data: { lockerId: null }
        });
        await tx.checkInEvent.updateMany({
          where: { lockerId: { in: lockerIds } },
          data: { lockerId: null }
        });
        const deletion = await tx.locker.deleteMany({
          where: { unitId, id: { in: lockerIds }, status: { not: 'IN_USE' }, ...lockerClaimWhere({ now: new Date() }) }
        });
        if (deletion.count !== lockerIds.length) throw { status: 409, message: 'Existem armários reservados ou ocupados. A malha foi preservada.' };
      }
    });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.json({ success: true });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao limpar malha de armários:', error);
    return res.status(500).json({ error: 'Erro interno ao limpar malha de armários.' });
  }
};

export const findActiveCheckInForSwap = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const rawQuery = String(req.query.q || '').trim();

    if (!rawQuery) {
      return res.status(400).json({ error: 'Informe o código da comanda, pulseira ou número do armário.' });
    }

    const upperQuery = rawQuery.toUpperCase();

    const checkIn = await prisma.checkIn.findFirst({
      where: {
        status: 'OPEN',
        shift: { unitId },
        OR: [
          { comandaCode: upperQuery },
          { wristband: { number: rawQuery } },
          { wristband: { nfcUid: rawQuery } },
          { locker: { number: rawQuery, unitId } },
          { player: { dcode: upperQuery } }
        ]
      },
      include: {
        player: true,
        wristband: true,
        locker: {
          include: { tier: true }
        }
      }
    });

    if (!checkIn) {
      return res.status(404).json({ error: 'Nenhuma comanda ativa encontrada com este identificador.' });
    }

    return res.json({
      checkInId: checkIn.id,
      comandaCode: checkIn.comandaCode,
      playerDcode: checkIn.player?.dcode || '',
      nickname: checkIn.player?.nickname || 'Cliente',
      wristbandNumber: checkIn.wristband?.number || null,
      currentLockerId: checkIn.locker?.id || null,
      currentLockerNumber: checkIn.locker?.number || null,
      currentLockerTier: checkIn.locker?.tier?.name || null
    });
  } catch (error) {
    console.error('Erro ao buscar comanda para troca de armário:', error);
    return res.status(500).json({ error: 'Erro interno ao buscar comanda.' });
  }
};

export const swapLocker = async (req, res) => {
  try {
    const unitId = req.user.unitId;
    const actorId = req.user.id;
    const { checkInId, newLockerId } = req.body;

    if (!checkInId || !newLockerId) {
      return res.status(400).json({ error: 'Comanda e novo armário são obrigatórios.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const checkIn = await tx.checkIn.findFirst({
        where: { id: checkInId, status: 'OPEN', shift: { unitId } }
      });

      if (!checkIn) {
        throw { status: 404, message: 'Comanda ativa não encontrada.' };
      }

      if (checkIn.lockerId === newLockerId) {
        throw { status: 400, message: 'O cliente já está utilizando este armário.' };
      }

      const newLocker = await tx.locker.findFirst({
        where: { id: newLockerId, unitId }
      });

      if (!newLocker) {
        throw { status: 404, message: 'Novo armário não encontrado.' };
      }

      if (newLocker.status !== 'AVAILABLE') {
        throw { status: 409, message: 'O armário selecionado não está disponível.' };
      }

      if (checkIn.lockerId) {
        await tx.locker.update({
          where: { id: checkIn.lockerId },
          data: { status: 'AVAILABLE' }
        });

        await tx.checkInEvent.create({
          data: {
            checkInId: checkIn.id,
            shiftId: checkIn.shiftId,
            actorId,
            lockerId: checkIn.lockerId,
            kind: 'LOCKER_UNASSIGNED',
            note: `Transferido para armário #${newLocker.number}`
          }
        });
      }

      await claimAvailableLocker(tx, { unitId, candidates: [newLocker] });

      const updatedCheckIn = await tx.checkIn.update({
        where: { id: checkIn.id },
        data: { lockerId: newLocker.id },
        include: { locker: { include: { tier: true } } }
      });

      await tx.checkInEvent.create({
        data: {
          checkInId: checkIn.id,
          shiftId: checkIn.shiftId,
          actorId,
          lockerId: newLocker.id,
          kind: 'LOCKER_ASSIGNED',
          note: `Troca realizada para armário #${newLocker.number}`
        }
      });

      return updatedCheckIn;
    });

    const io = req.app.get('io');
    if (io) io.emit('lockers_updated', { unitId });

    return res.json({ success: true, checkIn: result });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('Erro ao realizar troca de armário:', error);
    return res.status(500).json({ error: 'Erro interno ao trocar armário.' });
  }
};