import { Router } from 'express';
import { requireAuth } from '../../middlewares/authMiddleware.js';
import settingsRoutes from './settings.routes.js';
import tracksRoutes from './tracks.routes.js';
import playlistsRoutes from './playlists.routes.js';
import conductorRoutes from './conductor.routes.js';
import displayRoutes from './display.routes.js';
import jukeboxRoutes from './jukebox.routes.js';
import suggestionsRoutes from './suggestions.routes.js';

const router = Router();

router.use(requireAuth);
router.use('/settings', settingsRoutes);
router.use('/tracks', tracksRoutes);
router.use('/playlists', playlistsRoutes);
router.use('/conductor', conductorRoutes);
router.use('/display', displayRoutes);
router.use('/jukebox', jukeboxRoutes);
router.use('/suggestions', suggestionsRoutes);

export default router;
