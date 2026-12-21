import { Router } from 'express';
import {
  getCustomerTab,
  createConsumptionOrder,
  replaceConsumptionWristband,
  getBarQueue,
  deliverQueueItem
} from '../controllers/consumption.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tab/:identifier', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getCustomerTab);
router.post('/order', requireRole(['SYSTEM_SELF_SERVICE', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), createConsumptionOrder);
router.post('/wristband', requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), replaceConsumptionWristband);
router.get('/queue', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getBarQueue);
router.patch('/queue/:orderItemId/deliver', requireRole(['ATTENDANT', 'BARMAN', 'RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), deliverQueueItem);

export default router;
