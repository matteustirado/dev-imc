import { Router } from 'express';
import moduleTutorialRoutes from './moduleTutorial.routes.js';
import {
  getMyProfile,
  updateMyProfile,
  updateMyPreferences,
  changeMyPassword
} from '../controllers/profile.controller.js';
import { requireAuth, noStoreCache } from '../middlewares/authMiddleware.js';
import { passwordChangeLimiter, staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.use(noStoreCache, requireAuth);

router.use('/tutorials', moduleTutorialRoutes);
router.get('/me', getMyProfile);
router.patch('/me', staffUploadLimiter, updateMyProfile);
router.patch('/preferences', staffUploadLimiter, updateMyPreferences);
router.patch('/password', passwordChangeLimiter, changeMyPassword);

export default router;