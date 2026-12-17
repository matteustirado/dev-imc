import { Router } from 'express';
import {
  getDisplayBootstrap,
  postDisplayHeartbeat,
  postDisplayTrackEnded,
  postDisplayFailure,
  postDisplayLoudness
} from '../../controllers/dj/display.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.use(requireRole(['SYSTEM_CLIP_SCREEN', 'DEVELOPER']));

router.get('/bootstrap', getDisplayBootstrap);
router.post('/heartbeat', postDisplayHeartbeat);
router.post('/track-ended', postDisplayTrackEnded);
router.post('/report-failure', postDisplayFailure);
router.post('/report-loudness', postDisplayLoudness);

export default router;
