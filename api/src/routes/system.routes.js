import { Router } from 'express';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import { getSystemSettings, updateSystemSettings } from '../controllers/system.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, getSystemSettings);
router.post('/', requireAuth, requireRole(['ADMIN', 'DEVELOPER']), staffUploadLimiter, updateSystemSettings);

export default router;