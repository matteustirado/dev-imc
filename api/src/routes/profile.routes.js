import { Router } from 'express';
import {
  getMyProfile,
  updateMyProfile,
  updateMyPreferences,
  changeMyPassword
} from '../controllers/profile.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { passwordChangeLimiter, staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMyProfile);
router.patch('/me', staffUploadLimiter, updateMyProfile);
router.patch('/preferences', staffUploadLimiter, updateMyPreferences);
router.patch('/password', passwordChangeLimiter, changeMyPassword);

export default router;