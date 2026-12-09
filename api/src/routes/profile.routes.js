import { Router } from 'express';
import {
  getMyProfile,
  updateMyProfile,
  updateMyPreferences,
  changeMyPassword
} from '../controllers/profile.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/me', getMyProfile);
router.patch('/me', updateMyProfile);
router.patch('/preferences', updateMyPreferences);
router.patch('/password', changeMyPassword);

export default router;