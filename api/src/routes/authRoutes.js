import { Router } from 'express';
import { login, me, logout } from '../controllers/authController.js';
import { requireAuth } from '../middlewares/authMiddleware.js';
import { loginIpLimiter, loginAccountLimiter } from '../middlewares/rateLimitMiddleware.js';

const router = Router();

router.post('/login', loginIpLimiter, loginAccountLimiter, login);
router.get('/me', requireAuth, me);
router.post('/logout', logout);

export default router;