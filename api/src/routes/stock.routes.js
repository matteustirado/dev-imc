import { Router } from 'express';
import {
  getSuppliers,
  createSupplier,
  getInventoryItems,
  saveInventoryItem,
  deactivateInventoryItem,
  adjustStockCounts,
  registerStockLoss,
  getPurchaseOrders,
  createPurchaseOrder,
  getStockReceipts,
  createStockReceipt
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

router.post('/loss', registerStockLoss);

router.get('/purchases', getPurchaseOrders);
router.post('/purchases', createPurchaseOrder);

router.get('/invoices', getStockReceipts);
router.post('/invoices', createStockReceipt);

export default router;