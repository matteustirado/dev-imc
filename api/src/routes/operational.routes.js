import { Router } from 'express';
import {
  getOperationalSummary,
  getOperationalHistory
} from '../controllers/operational.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/summary', getOperationalSummary);
router.get('/history', getOperationalHistory);

export default router;