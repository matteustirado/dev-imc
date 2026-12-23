import { Router } from 'express';
import { requireAuth, requireRole, noStoreCache } from '../middlewares/authMiddleware.js';
import { sensitiveLookupLimiter, staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import { CLIENT_BLOCK_ROLES, CLIENT_BLOCK_MANAGER, canSubmitClientBlock } from '../services/clientBlockReview.service.js';
import { lookupBlockSubject, createClientBlock, matchGuestBlocks, listGuestBlocks, getGuestBlock, listClientBlockIncidents, getClientBlockDetail, getClientBlockPhoto, decideClientBlock, requestClientBlockFeedback } from '../controllers/clientBlock.controller.js';

const router = Router();
router.use(noStoreCache, requireAuth, requireRole(['RECEPTION', ...CLIENT_BLOCK_ROLES, 'DEVELOPER']));

function requireBlockRequester(req, res, next) {
  if (!canSubmitClientBlock(req.user)) return res.status(403).json({ error: 'Somente Supervisão, Gerência e DEV podem solicitar o bloqueio.' });
  next();
}

router.post('/lookup', requireBlockRequester, sensitiveLookupLimiter, lookupBlockSubject);
router.post('/guests/match', sensitiveLookupLimiter, matchGuestBlocks);
router.post('/incidents/list', requireRole(CLIENT_BLOCK_MANAGER), sensitiveLookupLimiter, listClientBlockIncidents);
router.post('/guests/list', requireRole([...CLIENT_BLOCK_ROLES, 'DEVELOPER']), sensitiveLookupLimiter, listGuestBlocks);
router.get('/guests/:id', sensitiveLookupLimiter, getGuestBlock);
router.post('/', requireBlockRequester, staffUploadLimiter, createClientBlock);
router.get('/:id', requireRole(CLIENT_BLOCK_MANAGER), getClientBlockDetail);
router.get('/:id/photo', requireRole(CLIENT_BLOCK_MANAGER), getClientBlockPhoto);
router.patch('/:id/decision', requireRole(CLIENT_BLOCK_MANAGER), decideClientBlock);
router.post('/:id/feedback', requestClientBlockFeedback);

export default router;
