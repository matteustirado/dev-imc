import { Router } from 'express';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getLostFoundItems,
  saveLostFoundItem,
  markLostFoundReturned,
  deleteLostFoundItem
} from '../controllers/lostFound.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/', getLostFoundItems);
router.post('/', staffUploadLimiter, saveLostFoundItem);
router.patch('/:id/return', markLostFoundReturned);
router.delete('/:id', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), deleteLostFoundItem);

export default router;