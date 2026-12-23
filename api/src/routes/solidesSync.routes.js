import { Router } from 'express';
import prisma from '../config/db.js';
import { requireAuth, requireRole, noStoreCache } from '../middlewares/authMiddleware.js';
import { createOperationLimiter, getClientIp } from '../middlewares/rateLimitMiddleware.js';
import { createSolidesReader, SolidesError } from '../services/solides.service.js';
import { createSolidesSyncService } from '../services/solidesSync.service.js';

const router = Router();
const service = createSolidesSyncService({prisma, reader:createSolidesReader()});
export const startSolidesSyncPolling=()=>service.startPolling();
const run = (handler,status=200) => async (req,res) => {
  try { return res.status(status).json(await handler(req)); }
  catch(error) {
    if (error instanceof SolidesError) return res.status(error.status).json({code:error.code,error:error.message});
    return res.status(500).json({code:'SYNC_INTERNAL_ERROR',error:'Não foi possível sincronizar.'});
  }
};
router.use(noStoreCache);
router.post('/webhook',createOperationLimiter({limit:60,keyGenerator:getClientIp}),
  createOperationLimiter({limit:120,keyGenerator:()=> 'solides-webhook-global'}),
  run(req=>service.webhook(req.headers,req.body),202));
router.use(requireAuth,requireRole(['ADMIN','DEVELOPER']),createOperationLimiter({limit:60}));
router.get('/status',run(req=>service.status(req.user)));
router.get('/audit',run(req=>service.audit(req.user,req.query)));
router.get('/directory',run(req=>service.directory(req.user,req.query)));
router.post('/reconcile',run(req=>service.manual(req.user)));
export default router;