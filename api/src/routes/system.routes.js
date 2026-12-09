import { Router } from 'express';
import { getSystemSettings, updateSystemSettings } from '../controllers/system.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/', requireAuth, getSystemSettings);
router.post('/', requireAuth, requireRole(['ADMIN', 'DEVELOPER']), updateSystemSettings);

export default router;