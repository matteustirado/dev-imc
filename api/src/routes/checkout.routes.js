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
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/account/:identifier', sensitiveLookupLimiter, getCheckoutAccount);
router.post('/', processCheckout);
router.patch('/block-consumption/:checkInId', toggleBlockConsumption);

export default router;