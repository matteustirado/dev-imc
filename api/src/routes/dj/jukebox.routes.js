import { Router } from 'express';
import {
  getBootstrap,
  lookupCustomer,
  createRequest,
  createSuggestion
} from '../../controllers/dj/jukebox.controller.js';
import { requireRole } from '../../middlewares/authMiddleware.js';
import {
  sensitiveLookupLimiter,
  jukeboxRequestLimiter,
  jukeboxSuggestionLimiter
} from '../../middlewares/rateLimitMiddleware.js';

const router = Router();

router.use(requireRole(['SYSTEM_JUKEBOX', 'DEVELOPER']));

router.get('/bootstrap', getBootstrap);
router.get('/customer/:identifier', sensitiveLookupLimiter, lookupCustomer);
router.post('/request', jukeboxRequestLimiter, createRequest);
router.post('/suggestions', jukeboxSuggestionLimiter, createSuggestion);

export default router;
