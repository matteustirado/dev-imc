import { Router } from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import {
  ALLOWED_MEDIA_FOLDERS,
  PUBLIC_MEDIA_FOLDERS,
  getMediaObject
} from '../services/storage.service.js';

const router = Router();

const SAFE_UNIT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_FILENAME_REGEX = /^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/;

const requireMediaAccess = (req, res, next) => {
  const { folder, unitId } = req.params;
  if (PUBLIC_MEDIA_FOLDERS.has(folder)) {
    return next();
  }

  return requireAuth(req, res, () => {
    if (req.user.role !== 'DEVELOPER' && req.user.unitId !== unitId) {
      return res.status(403).json({ error: 'Acesso negado a esta mídia.' });
    }
    return next();
  });
};

router.get('/:folder/:unitId/:filename', requireMediaAccess, async (req, res) => {
  const { folder, unitId, filename } = req.params;

  if (
    !ALLOWED_MEDIA_FOLDERS.has(folder) ||
    !SAFE_UNIT_REGEX.test(unitId) ||
    !SAFE_FILENAME_REGEX.test(filename)
  ) {
    return res.status(400).json({ error: 'Identificador de mídia inválido.' });
  }

  const key = `${folder}/${unitId}/${filename}`;

  try {
    const obj = await getMediaObject(key);

    res.setHeader('Content-Type', obj.ContentType || 'application/octet-stream');
    if (obj.ContentLength) {
      res.setHeader('Content-Length', String(obj.ContentLength));
    }
    res.setHeader(
      'Cache-Control',
      PUBLIC_MEDIA_FOLDERS.has(folder)
        ? 'public, max-age=31536000, immutable'
        : 'private, max-age=31536000, immutable'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    if (obj.Body && typeof obj.Body.pipe === 'function') {
      obj.Body.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      return obj.Body.pipe(res);
    }

    const bytes = await obj.Body.transformToByteArray();
    return res.send(Buffer.from(bytes));
  } catch (error) {
    if (error?.name === 'NoSuchKey' || error?.$metadata?.httpStatusCode === 404) {
      return res.status(404).json({ error: 'Imagem não encontrada.' });
    }
    if (error?.status) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error(`[R2 Media] Erro ao carregar ${key}:`, error.message);
    return res.status(500).json({ error: 'Erro interno ao carregar mídia.' });
  }
});

export default router;