import prisma from '../config/db.js';
import { releaseLocker, reserveLocker } from '../services/lockerHold.service.js';

const isDraftId = (id) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(id ?? ''));

export async function putLockerHold(req, res) {
  const { unitId, id: actorId } = req.user;
  const { draftId } = req.params;
  const { shiftId, lockerId } = req.body ?? {};
  if (!isDraftId(draftId) || typeof shiftId !== 'string' || typeof lockerId !== 'string' || !shiftId || !lockerId) {
    return res.status(400).json({ error: 'Informe o armário e o turno para reservar.' });
  }

  try {
    const hold = await prisma.$transaction((tx) => reserveLocker(tx, { unitId, actorId, shiftId, lockerId, draftId }));
    req.app.get('io')?.emit('lockers_updated', { unitId, reason: 'hold' });
    return res.json(hold);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    if (error.code === 'P2002' || error.code === 'P2034') {
      return res.status(409).json({ error: 'A reserva mudou. Tente selecionar o armário novamente.' });
    }
    console.error('Erro ao reservar armário:', error);
    return res.status(500).json({ error: 'Não foi possível reservar o armário.' });
  }
}

export async function removeLockerHold(req, res) {
  const { unitId, id: actorId } = req.user;
  const { draftId } = req.params;
  if (!isDraftId(draftId)) return res.status(400).json({ error: 'Reserva inválida.' });

  try {
    const released = await releaseLocker(prisma, { unitId, actorId, draftId });
    if (released.count) req.app.get('io')?.emit('lockers_updated', { unitId, reason: 'hold' });
    return res.json({ success: true });
  } catch (error) {
    console.error('Erro ao soltar armário:', error);
    return res.status(500).json({ error: 'Não foi possível soltar o armário. A reserva expira automaticamente.' });
  }
}
