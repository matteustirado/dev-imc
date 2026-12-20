import { Router } from 'express';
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
  deleteOpenShift
} from '../controllers/devCleanup.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tickets', getTickets);
router.post('/tickets', createTicket);
router.post('/tickets/:id/messages', replyTicket);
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

export default router;
