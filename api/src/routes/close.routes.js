import { Router } from 'express';
import {
  getCurrentCloseData,
  createCashMovement,
  deleteCashMovement,
  finalizeShiftClose
} from '../controllers/close.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/current', getCurrentCloseData);
router.post('/movements', createCashMovement);
router.delete('/movements/:id', deleteCashMovement);
router.post('/finalize', finalizeShiftClose);

export default router;