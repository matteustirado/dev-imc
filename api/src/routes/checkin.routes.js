import { Router } from 'express';
import {
  prepareCheckIn,
  checkWristbandAvailability,
  lookupActiveCheckIn,
  getActiveCheckIns,
  createCheckin
} from '../controllers/checkin.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/prepare', prepareCheckIn);
router.get('/active', getActiveCheckIns);
router.get('/lookup', lookupActiveCheckIn);
router.get('/wristband/:hash', checkWristbandAvailability);
router.post('/', createCheckin);

export default router;