import { Router } from 'express';
import { staffUploadLimiter, marketingTranslateLimiter } from '../middlewares/rateLimitMiddleware.js';
import express from 'express';
import multer from 'multer';
import {
  translateMarketingText,
  uploadMarketingMedia,
  getMarketingSiteConfig,
  updateMarketingSiteConfig,
  getMarketingPosts,
  saveMarketingPost,
  deleteMarketingPost,
  getMarketingCoupons,
  updateMarketingCoupon,
  getMarketingContacts,
  updateMarketingContact,
  deleteMarketingContact
} from '../controllers/marketing.controller.js';
import { requireAuth, requireRole } from '../middlewares/authMiddleware.js';
import { MAX_SITE_IMAGE_BYTES } from '../utils/fileSecurity.js';

const router = Router();
const jsonParser = express.json({ limit: '5mb' });

const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SITE_IMAGE_BYTES,
    files: 1,
    fields: 5
  }
});

function handleSiteMediaUpload(req, res, next) {
  mediaUpload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'A imagem excede o limite máximo de 5 MB.' });
    }
    return res.status(400).json({ error: 'Erro ao processar o arquivo enviado.' });
  });
}

router.use(requireAuth);
router.use(requireRole(['MARKETING', 'ADMIN', 'DEVELOPER']));

router.post('/translate', marketingTranslateLimiter, jsonParser, translateMarketingText);
router.post('/media', staffUploadLimiter, handleSiteMediaUpload, uploadMarketingMedia);

router.get('/site-config', getMarketingSiteConfig);
router.put('/site-config', jsonParser, updateMarketingSiteConfig);

router.get('/posts', getMarketingPosts);
router.post('/posts', jsonParser, saveMarketingPost);
router.put('/posts/:id', jsonParser, saveMarketingPost);
router.delete('/posts/:id', deleteMarketingPost);

router.get('/coupons', getMarketingCoupons);
router.patch('/coupons/:id', jsonParser, updateMarketingCoupon);

router.get('/contacts', getMarketingContacts);
router.patch('/contacts/:id', jsonParser, updateMarketingContact);
router.delete('/contacts/:id', deleteMarketingContact);

export default router;
