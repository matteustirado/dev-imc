import { Router } from 'express';
import {
  checkUsernameAvailability,
  registerClient,
  loginClient,
  getClientMe
} from '../controllers/clientPortal.controller.js';
import { requireClientAuth, requirePortalWriteOrigin, logoutClientSession } from '../middlewares/clientAuthMiddleware.js';
import { publicReadLimiter, clientAuthLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.get('/check-username', publicReadLimiter, checkUsernameAvailability);
router.post('/register', requirePortalWriteOrigin, clientAuthLimiter, registerClient);
router.post('/login', requirePortalWriteOrigin, clientAuthLimiter, loginClient);
router.post('/logout', requirePortalWriteOrigin, logoutClientSession);
router.get('/me', requireClientAuth, getClientMe);

export default router;