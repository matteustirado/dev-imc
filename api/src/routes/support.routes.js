import { Router } from 'express';
import {
  getTickets,
  createTicket,
  replyTicket,
  updateTicketStatus,
  getDevOverview,
  runDevTest
} from '../controllers/support.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/tickets', getTickets);
router.post('/tickets', createTicket);
router.post('/tickets/:id/messages', replyTicket);
router.patch('/tickets/:id/status', updateTicketStatus);

router.get('/dev/overview', requireRole(['DEVELOPER']), getDevOverview);
router.post('/dev/test', requireRole(['DEVELOPER']), runDevTest);

export default router;