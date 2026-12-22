import { Router } from 'express';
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
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tickets', getTickets);
router.post('/tickets', staffUploadLimiter, createTicket);
router.post('/tickets/:id/messages', staffUploadLimiter, replyTicket);
router.patch('/tickets/:id/status', updateTicketStatus);

router.get('/dev/overview', requireRole(['DEVELOPER']), getDevOverview);
router.post('/dev/test', requireRole(['DEVELOPER']), runDevTest);

router.get('/dev/test-checkins', requireRole(['DEVELOPER']), listTestCheckIns);
router.post('/dev/test-checkins', requireRole(['DEVELOPER']), createTestCheckIn);
router.delete('/dev/test-checkins/:id', requireRole(['DEVELOPER']), deleteTestCheckIn);

router.get('/dev/cleanup/checkin/:identifier', requireRole(['DEVELOPER']), previewCheckInDeletion);
router.delete('/dev/cleanup/checkin/:id', requireRole(['DEVELOPER']), deleteOpenCheckIn);
router.get('/dev/cleanup/shift/:identifier', requireRole(['DEVELOPER']), previewShiftDeletion);
router.delete('/dev/cleanup/shift/:id', requireRole(['DEVELOPER']), deleteOpenShift);

router.get('/dev/qa-shift', requireRole(['DEVELOPER']), getQaShiftAvailability);
router.post('/dev/qa-shift', requireRole(['DEVELOPER']), openQaShift);
router.get('/dev/qa-closing/:identifier', requireRole(['DEVELOPER']), previewQaClosingDeletion);
router.delete('/dev/qa-closing/:id', requireRole(['DEVELOPER']), removeQaClosing);

router.get('/dev/qa-native', requireRole(['DEVELOPER']), getNativeQa);
router.post('/dev/qa-native/:action', requireRole(['DEVELOPER']), nativeQaAction);

export default router;
