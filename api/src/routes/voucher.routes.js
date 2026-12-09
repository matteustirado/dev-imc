import { Router } from 'express';
import {
  getVouchers,
  getPendingChildVouchers,
  saveVoucher,
  toggleVoucherStatus,
  deleteVoucher,
  validateVoucherCode,
  getAutomaticPromotions
} from '../controllers/voucher.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { sensitiveLookupLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

const MANAGE_VOUCHER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

router.use(requireAuth);

router.get('/active-automatic', getAutomaticPromotions);
router.post('/validate', sensitiveLookupLimiter, validateVoucherCode);

router.get('/', requireRole(MANAGE_VOUCHER_ROLES), getVouchers);
router.get('/children', requireRole(MANAGE_VOUCHER_ROLES), getPendingChildVouchers);
router.post('/', requireRole(MANAGE_VOUCHER_ROLES), saveVoucher);
router.patch('/:id/toggle', requireRole(MANAGE_VOUCHER_ROLES), toggleVoucherStatus);
router.delete('/:id', requireRole(MANAGE_VOUCHER_ROLES), deleteVoucher);

export default router;