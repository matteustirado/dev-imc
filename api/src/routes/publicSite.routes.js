import { Router } from 'express';
import express from 'express';
import multer from 'multer';
import {
  recordPublicPageView,
  getPublicSiteData,
  getPublicOccupancy,
  getPublicNowPlaying,
  getPublicPosts,
  getPublicPostBySlug,
  submitContactMessage,
  submitCareerApplication,
  streamPublicEvents
} from '../controllers/publicSite.controller.js';
import {
  publicReadLimiter,
  publicEventConnectLimiter,
  publicContactLimiter,
  publicCareersLimiter
} from '../middlewares/rateLimitMiddleware.js';
import { MAX_RESUME_BYTES } from '../utils/fileSecurity.js';
import { optionalClientAuth } from '../middlewares/clientAuthMiddleware.js';

const router = Router();
const jsonParser = express.json({ limit: '256kb' });

const resumeUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RESUME_BYTES,
    files: 1,
    fields: 20, fieldSize: 16384, fieldNameSize: 64, parts: 22
  }
});

function handleResumeUpload(req, res, next) {
  resumeUpload.single('resume')(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          code: 'FILE_TOO_LARGE',
          message: 'O currículo excede o limite máximo de 5 MB.',
          details: { maxBytes: MAX_RESUME_BYTES }
        });
      }
      return res.status(400).json({
        code: 'UPLOAD_ERROR',
        message: 'Erro ao processar o arquivo enviado.',
        details: { multerCode: err.code }
      });
    }

    return res.status(400).json({
      code: 'UPLOAD_ERROR',
      message: 'Requisição multipart inválida.',
      details: {}
    });
  });
}

router.post('/metrics/page-view', publicReadLimiter, express.json({limit:'256b'}), recordPublicPageView);
router.get('/events', publicEventConnectLimiter, streamPublicEvents);
router.get('/site-data', publicReadLimiter, getPublicSiteData);
router.get('/occupancy', publicReadLimiter, getPublicOccupancy);
router.get('/now-playing', publicReadLimiter, getPublicNowPlaying);
router.get('/posts', publicReadLimiter, getPublicPosts);
router.get('/posts/:slug', publicReadLimiter, getPublicPostBySlug);

router.post('/contact', publicContactLimiter, optionalClientAuth, jsonParser, submitContactMessage);
router.post('/careers', publicCareersLimiter, optionalClientAuth, handleResumeUpload, submitCareerApplication);

export default router;
