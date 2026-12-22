import { Router } from 'express';
import { clientUploadLimiter } from '../middlewares/rateLimitMiddleware.js';
import express from 'express';
import multer from 'multer';
import {
  updateClientProfile,
  uploadClientAvatar,
  deleteClientAvatar,
  changeClientPassword,
  deleteClientAccountSelf,
  getClientVouchers
} from '../controllers/clientPortal.controller.js';
import { requireClientAuth } from '../middlewares/clientAuthMiddleware.js';
import { MAX_AVATAR_BYTES } from '../utils/fileSecurity.js';

const router = Router();
const jsonParser = express.json({ limit: '128kb' });

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AVATAR_BYTES,
    files: 1,
    fields: 5
  }
});

function handleAvatarUpload(req, res, next) {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        code: 'FILE_TOO_LARGE',
        message: 'O avatar excede o limite máximo de 2 MB.',
        details: { maxBytes: MAX_AVATAR_BYTES }
      });
    }
    return res.status(400).json({
      code: 'UPLOAD_ERROR',
      message: 'Erro ao processar o upload do avatar.',
      details: {}
    });
  });
}

router.use(requireClientAuth);

router.patch('/profile', jsonParser, updateClientProfile);
router.post('/avatar', clientUploadLimiter, handleAvatarUpload, uploadClientAvatar);
router.delete('/avatar', deleteClientAvatar);
router.patch('/password', jsonParser, changeClientPassword);
router.delete('/', jsonParser, deleteClientAccountSelf);
router.get('/vouchers', getClientVouchers);

export default router;