import { Router } from 'express';
import { staffSearchLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  prepareCheckIn,
  checkWristbandAvailability,
  lookupActiveCheckIn,
  lookupClientByUsername,
  getActiveCheckIns,
  createCheckin
} from '../controllers/checkin.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/prepare', prepareCheckIn);
router.get('/active', getActiveCheckIns);
router.get('/lookup', staffSearchLimiter, lookupActiveCheckIn);
router.get('/client/:username', staffSearchLimiter, lookupClientByUsername);
router.get('/wristband/:hash', staffSearchLimiter, checkWristbandAvailability);
router.post('/', createCheckin);

export default router;
