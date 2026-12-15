import { Router } from 'express';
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
router.get('/lookup', lookupActiveCheckIn);
router.get('/client/:username', lookupClientByUsername);
router.get('/wristband/:hash', checkWristbandAvailability);
router.post('/', createCheckin);

export default router;
