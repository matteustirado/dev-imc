import { Router } from 'express';
import {
  inspectTrack,
  listTracks,
  createTrack,
  updateTrack,
  deleteTrack
} from '../../controllers/dj/tracks.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.use(requireRole(['DJ', 'ADMIN', 'DEVELOPER']));

router.post('/inspect', inspectTrack);
router.get('/', listTracks);
router.post('/', createTrack);
router.patch('/:id', updateTrack);
router.delete('/:id', deleteTrack);

export default router;
