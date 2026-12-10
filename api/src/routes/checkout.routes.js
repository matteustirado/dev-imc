import { Router } from 'express';
import {
  getCheckoutAccount,
  processCheckout,
  toggleBlockConsumption
} from '../controllers/checkout.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { sensitiveLookupLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/account/:identifier',
  requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  sensitiveLookupLimiter,
  getCheckoutAccount
);
router.post(
  '/',
  requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  processCheckout
);
router.patch(
  '/block-consumption/:checkInId',
  requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  toggleBlockConsumption
);

export default router;