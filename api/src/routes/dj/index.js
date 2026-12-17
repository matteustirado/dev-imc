import { Router } from 'express';
import { requireAuth } from '../../middlewares/authMiddleware.js';
import settingsRoutes from './settings.routes.js';

const router = Router();

router.use(requireAuth);
router.use('/settings', settingsRoutes);

export default router;
