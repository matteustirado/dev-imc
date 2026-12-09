import { Router } from 'express';
import {
  getEligibleReturns,
  reopenCheckIn,
  blockReturns
} from '../controllers/return.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/eligible', getEligibleReturns);
router.post('/reopen', reopenCheckIn);
router.post('/block', blockReturns);

export default router;