import { Router } from 'express';
import {
  getSuppliers,
  createSupplier,
  getInventoryItems,
  saveInventoryItem,
  deactivateInventoryItem,
  adjustStockCounts
} from '../controllers/stock.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/suppliers', getSuppliers);
router.post('/suppliers', createSupplier);

router.get('/inventory', getInventoryItems);
router.post('/inventory', saveInventoryItem);
router.delete('/inventory/:id', deactivateInventoryItem);
router.post('/inventory/count', adjustStockCounts);

export default router;