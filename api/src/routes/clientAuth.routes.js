import { Router } from 'express';
import {
  checkUsernameAvailability,
  registerClient,
  loginClient,
  getClientMe
} from '../controllers/clientPortal.controller.js';
import { requireClientAuth } from '../middlewares/clientAuthMiddleware.js';
import { publicReadLimiter, clientAuthLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.get('/check-username', publicReadLimiter, checkUsernameAvailability);
router.post('/register', clientAuthLimiter, registerClient);
router.post('/login', clientAuthLimiter, loginClient);
router.get('/me', requireClientAuth, getClientMe);

export default router;