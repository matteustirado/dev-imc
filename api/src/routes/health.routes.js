import { Router } from 'express';
import {
  getLive,
  getReady,
  getSpeedTestPayload
} from '../controllers/health.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.get('/live', getLive);
router.get('/ready', getReady);
router.get('/speed', requireAuth, getSpeedTestPayload);

export default router;