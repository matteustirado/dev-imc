import { Router } from 'express';
import { reportGenerationLimiter } from '../middlewares/rateLimitMiddleware.js';
import { generateReport } from '../controllers/reports.controller.js';
import { requireAuth, requireRole, noStoreCache } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth, noStoreCache);
router.use(requireRole(['ADMIN', 'DEVELOPER']));

router.post('/generate', reportGenerationLimiter, generateReport);

export default router;