import { Router } from 'express';
import { staffSearchLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getCustomerTab,
  createConsumptionOrder,
  getBarQueue,
  deliverQueueItem
} from '../controllers/consumption.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tab/:identifier', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), staffSearchLimiter, getCustomerTab);
router.post('/order', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createConsumptionOrder);
router.get('/queue', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getBarQueue);
router.patch('/queue/:orderItemId/deliver', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), deliverQueueItem);

export default router;
