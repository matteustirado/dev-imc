import { Router } from 'express';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import { getSystemSettings, updateSystemSettings, setPublicPricingVisibility } from '../controllers/system.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, getSystemSettings);
router.post('/', requireAuth, requireRole(['ADMIN', 'DEVELOPER']), staffUploadLimiter, updateSystemSettings);

router.patch('/public-pricing', requireAuth, requireRole(['ADMIN', 'DEVELOPER']), staffUploadLimiter, setPublicPricingVisibility);

export default router;