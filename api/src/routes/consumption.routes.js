import { Router } from 'express';
import { staffSearchLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getCustomerTab,
  createConsumptionOrder,
  getBarQueue,
  getBarPresence,
  deliverQueueItem
} from '../controllers/consumption.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { BAR_PRESENCE_ROLES } from '../services/barPresence.service.js';

const router = Router();

router.use(requireAuth);

router.get('/tab/:identifier', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), staffSearchLimiter, getCustomerTab);
router.post('/order', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createConsumptionOrder);
router.get('/presence', requireRole(BAR_PRESENCE_ROLES), getBarPresence);
router.get('/queue', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getBarQueue);
router.patch('/queue/:orderItemId/deliver', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), deliverQueueItem);

export default router;
