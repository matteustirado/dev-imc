import { Router } from 'express';
import { staffSearchLimiter } from '../middlewares/rateLimitMiddleware.js';
import { getPrinterConfig, getReceiptByCode } from '../controllers/printer.controller.js';
import { requireAuth } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/config', getPrinterConfig);
router.get('/receipt/:code', staffSearchLimiter, getReceiptByCode);

export default router;