import { Router } from 'express';
import { staffUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import {
  getTeam,
  saveFixedMember,
  toggleFixedMember,
  deleteFixedMember,
  saveFreelaMember,
  toggleFreelaMember,
  deleteFreelaMember
} from '../controllers/team.controller.js';
import {
  getRecruitmentApplications,
  updateRecruitmentApplication,
  downloadApplicationResume,
  deleteRecruitmentApplication
} from '../controllers/recruitment.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole(['SUPERVISOR', 'ADMIN', 'DEVELOPER']));

router.get('/', getTeam);
router.post('/fixed', staffUploadLimiter, saveFixedMember);
router.patch('/fixed/:id/toggle', toggleFixedMember);
router.delete('/fixed/:id', deleteFixedMember);

router.post('/freela', staffUploadLimiter, saveFreelaMember);
router.patch('/freela/:id/toggle', toggleFreelaMember);
router.delete('/freela/:id', deleteFreelaMember);

router.get('/recruitment', getRecruitmentApplications);
router.patch('/recruitment/:id', updateRecruitmentApplication);
router.get('/recruitment/:id/resume', staffUploadLimiter, downloadApplicationResume);
router.delete('/recruitment/:id', deleteRecruitmentApplication);

export default router;