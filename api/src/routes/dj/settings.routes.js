import { Router } from 'express';
import {
  getDjSettings,
  updateDjSettings,
  getJukeboxProducts
} from '../../controllers/dj/settings.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';

const router = Router();

router.get(
  '/',
  requireRole(['ADMIN', 'DEVELOPER', 'DJ', 'SYSTEM_JUKEBOX', 'SYSTEM_CLIP_SCREEN']),
  getDjSettings
);

router.get('/products', requireRole(['ADMIN', 'DEVELOPER']), getJukeboxProducts);
router.put('/', requireRole(['ADMIN', 'DEVELOPER']), updateDjSettings);

export default router;
