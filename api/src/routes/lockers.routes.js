import { Router } from 'express';
import {
  getLockerTiers,
  saveLockerTier,
  deleteLockerTier,
  getLockers,
  createLockersBatch,
  updateLocker,
  deleteLocker,
  clearLockers,
  findActiveCheckInForSwap,
  swapLocker
} from '../controllers/lockers.controller.js';
import { putLockerHold, removeLockerHold } from '../controllers/lockerHold.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

const OPERATIONAL_ROLES = ['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER'];
const MANAGE_LOCKER_ROLES = ['SUPERVISOR', 'ADMIN', 'DEVELOPER'];

router.use(requireAuth);

router.get('/tiers', requireRole(OPERATIONAL_ROLES), getLockerTiers);
router.post('/tiers', requireRole(MANAGE_LOCKER_ROLES), saveLockerTier);
router.delete('/tiers/:id', requireRole(MANAGE_LOCKER_ROLES), deleteLockerTier);

router.get('/', requireRole(OPERATIONAL_ROLES), getLockers);
router.put('/hold/:draftId', requireRole(OPERATIONAL_ROLES), putLockerHold);
router.delete('/hold/:draftId', requireRole(OPERATIONAL_ROLES), removeLockerHold);
router.post('/batch', requireRole(MANAGE_LOCKER_ROLES), createLockersBatch);
router.delete('/clear', requireRole(MANAGE_LOCKER_ROLES), clearLockers);
router.put('/:id', requireRole(MANAGE_LOCKER_ROLES), updateLocker);
router.delete('/:id', requireRole(MANAGE_LOCKER_ROLES), deleteLocker);

router.get('/find-checkin', requireRole(OPERATIONAL_ROLES), findActiveCheckInForSwap);
router.post('/swap', requireRole(OPERATIONAL_ROLES), swapLocker);

export default router;