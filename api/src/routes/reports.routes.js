import { Router } from 'express';
import { generateReport } from '../controllers/reports.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['ADMIN', 'DEVELOPER']));

router.post('/generate', generateReport);

export default router;