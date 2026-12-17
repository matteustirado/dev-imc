import { Router } from 'express';
import { requireAuth } from '../../middlewares/authMiddleware.js';
import settingsRoutes from './settings.routes.js';
import tracksRoutes from './tracks.routes.js';

const router = Router();

router.use(requireAuth);
router.use('/settings', settingsRoutes);
router.use('/tracks', tracksRoutes);

export default router;
