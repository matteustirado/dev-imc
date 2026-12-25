import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getDeveloperPanel } from '../controllers/developerPanel.controller.js';
import { previewOrphanRepair, confirmOrphanRepair } from '../controllers/developerRepair.controller.js';
import { requireHumanDeveloper } from '../services/developerPanel.service.js';
import {requireManualCleanupConfirmation} from '../middlewares/manualCleanupMiddleware.js';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getTickets,
  createTicket,
  replyTicket,
  updateTicketStatus,
  getDevOverview,
  runDevTest
} from '../controllers/support.controller.js';
import {
  listTestCheckIns,
  createTestCheckIn,
  deleteTestCheckIn,
  previewCheckInDeletion,
  deleteOpenCheckIn,
  previewShiftDeletion,
  deleteOpenShift,
  getQaShiftAvailability,
  previewQaClosingDeletion,
  removeQaClosing
} from '../controllers/devCleanup.controller.js';
import { openQaShift } from '../controllers/shift.controller.js';
import { getNativeQa, nativeQaAction } from '../controllers/nativeQa.controller.js';
import { requireAuth, requireRole, noStoreCache } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tickets', getTickets);
router.post('/tickets', staffUploadLimiter, createTicket);
router.post('/tickets/:id/messages', staffUploadLimiter, replyTicket);
router.patch('/tickets/:id/status', updateTicketStatus);

const devReadLimit=rateLimit({windowMs:60000,limit:20,keyGenerator:req=>req.user.id,standardHeaders:true,legacyHeaders:false});
const devActionLimit=rateLimit({windowMs:60000,limit:10,keyGenerator:req=>req.user.id,standardHeaders:true,legacyHeaders:false});
router.use('/dev', requireHumanDeveloper, noStoreCache);
router.get('/dev/panel', devReadLimit, getDeveloperPanel);
const repairLimit=rateLimit({windowMs:15*60000,limit:5,keyGenerator:req=>req.user.id,standardHeaders:true,legacyHeaders:false});
router.get('/dev/repair/orphans', devReadLimit, previewOrphanRepair);
router.post('/dev/repair/orphans', repairLimit, confirmOrphanRepair);
router.get('/dev/overview', devReadLimit, requireRole(['DEVELOPER']), getDevOverview);
router.post('/dev/test', devActionLimit, requireRole(['DEVELOPER']), runDevTest);

router.get('/dev/test-checkins', requireRole(['DEVELOPER']), listTestCheckIns);
router.post('/dev/test-checkins', requireRole(['DEVELOPER']), createTestCheckIn);
router.delete('/dev/test-checkins/:id', requireRole(['DEVELOPER']), deleteTestCheckIn);

router.get('/dev/cleanup/checkin/:identifier', requireRole(['DEVELOPER']), previewCheckInDeletion);
router.delete('/dev/cleanup/checkin/:id', repairLimit, requireManualCleanupConfirmation, deleteOpenCheckIn);
router.get('/dev/cleanup/shift/:identifier', requireRole(['DEVELOPER']), previewShiftDeletion);
router.delete('/dev/cleanup/shift/:id', repairLimit, requireManualCleanupConfirmation, deleteOpenShift);

router.get('/dev/qa-shift', requireRole(['DEVELOPER']), getQaShiftAvailability);
router.post('/dev/qa-shift', requireRole(['DEVELOPER']), openQaShift);
router.get('/dev/qa-closing/:identifier', requireRole(['DEVELOPER']), previewQaClosingDeletion);
router.delete('/dev/qa-closing/:id', requireRole(['DEVELOPER']), removeQaClosing);

router.get('/dev/qa-native', requireRole(['DEVELOPER']), getNativeQa);
router.post('/dev/qa-native/:action', requireRole(['DEVELOPER']), nativeQaAction);

export default router;
