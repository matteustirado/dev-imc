import { Router } from 'express';
import {
  getEligibleReturns,
  reopenCheckIn,
  blockReturns
} from '../controllers/return.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/eligible', requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getEligibleReturns);
router.post('/reopen', requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), reopenCheckIn);
router.post('/block', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), blockReturns);

export default router;