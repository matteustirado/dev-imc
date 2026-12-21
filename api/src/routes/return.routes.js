import { Router } from 'express';
import {
  getEligibleReturns,
  reopenCheckIn
} from '../controllers/return.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { sensitiveLookupLimiter } from '../middlewares/rateLimitMiddleware.js';
import { requestReturnBlock } from '../controllers/returnBlock.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/eligible', requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), getEligibleReturns);
router.post('/reopen', requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']), reopenCheckIn);
router.post('/block', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), sensitiveLookupLimiter, requestReturnBlock);

export default router;