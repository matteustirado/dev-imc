import prisma from '../config/db.js';
import { requireAuth,noStoreCache } from '../middlewares/authMiddleware.js';
import { createOperationLimiter } from '../middlewares/rateLimitMiddleware.js';
import { createNativeHrService } from '../services/nativeHr.service.js';
import { createHrRouter } from './hrRouter.js';

export default createHrRouter({service:createNativeHrService(prisma),middleware:[noStoreCache,requireAuth,createOperationLimiter({limit:60})]});