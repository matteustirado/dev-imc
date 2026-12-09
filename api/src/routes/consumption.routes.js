import { Router } from 'express';
import {
  getCustomerTab,
  createConsumptionOrder,
  getBarQueue,
  deliverQueueItem
} from '../controllers/consumption.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tab/:identifier', getCustomerTab);
router.post('/order', createConsumptionOrder);
router.get('/queue', getBarQueue);
router.patch('/queue/:orderItemId/deliver', deliverQueueItem);

export default router;