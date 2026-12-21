import prisma from '../config/db.js';
import { canSubmitClientBlock } from '../services/clientBlockReview.service.js';
import { formatNotificationRecord } from '../services/notification.service.js';
import { createReturnBlockRequestTx, readReturnBlockRequest } from '../services/returnBlockReview.service.js';

export async function requestReturnBlock(req, res) {
  const actor = req.user;
  if (!canSubmitClientBlock(actor)) {
    return res.status(403).json({ error: 'Somente Supervisão, Gerência e DEV podem solicitar a remoção.' });
  }

  try {
    const request = readReturnBlockRequest(req.body);
    const notice = await prisma.$transaction((tx) => createReturnBlockRequestTx(tx, { actor, ...request }));
    const io = req.app.get('io');
    if (io?.toUser) {
      for (const recipient of notice.recipients) {
        io.toUser(recipient.userId, 'notification_new', {
          notification: formatNotificationRecord({ ...recipient, notification: notice })
        });
      }
    }
    return res.status(201).json({ id: notice.id, status: 'PENDING' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Erro ao solicitar remoção de retorno:', error);
    return res.status(500).json({ error: 'Não foi possível solicitar a remoção do retorno.' });
  }
}
