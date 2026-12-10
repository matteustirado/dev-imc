import { Router } from 'express';
import { openShift, getCurrentShift } from '../controllers/shift.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.post('/open', openShift);
router.get('/current', getCurrentShift);

export default router;