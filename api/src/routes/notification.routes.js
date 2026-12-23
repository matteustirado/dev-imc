import { Router } from 'express';
import { listHrAnnouncements, publishHrAnnouncement } from '../controllers/hrAnnouncement.controller.js';
import { chatWriteLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  confirmNotification,
  createApprovalRequest,
  getMyApprovalRequests,
  decideApprovalRequest,
  getDevReleaseNotes,
  publishDevReleaseNote
} from '../controllers/notification.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', getNotifications);
router.get('/hr/announcements', requireRole(['ADMIN']), listHrAnnouncements);
router.post('/hr/announcements', requireRole(['ADMIN']), chatWriteLimiter, publishHrAnnouncement);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);
router.patch('/:id/confirm', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), confirmNotification);

router.post(
  '/approvals/request',
  requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  createApprovalRequest
);
router.get(
  '/approvals/mine',
  requireRole(['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  getMyApprovalRequests
);
router.patch(
  '/:id/decision',
  requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']),
  decideApprovalRequest
);

router.get('/dev/releases', requireRole(['DEVELOPER']), getDevReleaseNotes);
router.post('/dev/releases', requireRole(['DEVELOPER']), publishDevReleaseNote);

export default router;
