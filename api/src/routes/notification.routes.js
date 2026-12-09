import { Router } from 'express';
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  confirmNotification,
  getDevReleaseNotes,
  publishDevReleaseNote
} from '../controllers/notification.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', getNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', markNotificationRead);
router.patch('/:id/confirm', requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']), confirmNotification);

router.get('/dev/releases', requireRole(['DEVELOPER']), getDevReleaseNotes);
router.post('/dev/releases', requireRole(['DEVELOPER']), publishDevReleaseNote);

export default router;