import { Router } from 'express';
import {
  getConductorState,
  playConductor,
  pauseConductor,
  skipConductor,
  overrideQueue,
  vetoQueue,
  activateConductorPlaylist,
  muteConductor,
  guestConductor
} from '../../controllers/dj/conductor.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.use(requireRole(['DJ', 'ADMIN', 'DEVELOPER']));

router.get('/state', getConductorState);
router.post('/play', playConductor);
router.post('/pause', pauseConductor);
router.post('/skip', skipConductor);
router.post('/mute', muteConductor);
router.post('/guest', guestConductor);
router.post('/override', overrideQueue);
router.delete('/queue/:id', vetoQueue);
router.post('/playlist/:id/activate', activateConductorPlaylist);

export default router;
