import { Router } from 'express';
import { claimClientVoucher } from '../controllers/clientPortal.controller.js';
import { requireClientAuth } from '../middlewares/clientAuthMiddleware.js';

const router = Router();

router.post('/vouchers/claim', requireClientAuth, claimClientVoucher);

export default router;