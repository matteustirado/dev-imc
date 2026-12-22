import { Router } from 'express';
import { staffSearchLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getClients,
  getClientDetail,
  updateClientCriticalData,
  resetClientPassword,
  toggleClientBlock,
  deleteClientAccountByStaff
} from '../controllers/clients.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/', staffSearchLimiter, getClients);
router.get('/:id', staffSearchLimiter, getClientDetail);
router.patch('/:id', updateClientCriticalData);
router.post('/:id/reset-password', resetClientPassword);
router.patch('/:id/block', toggleClientBlock);
router.delete('/:id', deleteClientAccountByStaff);

export default router;