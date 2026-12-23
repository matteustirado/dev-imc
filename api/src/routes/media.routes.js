import { Router } from 'express';
import { requireAuth } from '../middlewares/authMiddleware.js';
import prisma from '../config/db.js';
import { clientAvatarAccess, readClientAvatar } from '../services/clientAvatar.service.js';
import {
  ALLOWED_MEDIA_FOLDERS,
  PUBLIC_MEDIA_FOLDERS,
  getMediaObject,
  extractMediaKey
} from '../services/storage.service.js';

const router = Router();

const SAFE_UNIT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_FILENAME_REGEX = /^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/;

router.get('/client-avatar/:unitId/:clientId', (req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return requireAuth(req, res, next);
}, async (req, res) => {
  const { unitId, clientId } = req.params;
  if (!SAFE_UNIT_REGEX.test(unitId) || !SAFE_UNIT_REGEX.test(clientId)) {
    return res.status(400).json({ error: 'Identificador de cliente inválido.' });
  }

  const access = clientAvatarAccess(req.user, unitId);
  if (!access) return res.status(403).json({ error: 'Acesso negado ao avatar.' });

  try {
    const client = await prisma.clientAccount.findFirst({
      where: {
        id: clientId,
        unitId,
        ...(access.requireOpenCheckIn ? { checkIns: { some: { status: 'OPEN', shift: { unitId } } } } : {})
      },
      select: { unitId: true, avatarUrl: true }
    });
    const avatar = await readClientAvatar(client);
    if (!avatar) return res.status(404).json({ error: 'Imagem não encontrada.' });

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return res.type(avatar.mime).send(avatar.buffer);
  } catch {
    return res.status(500).json({ error: 'Erro interno ao carregar avatar.' });
  }
});

const requireMediaAccess = (req, res, next) => {
  const { folder, unitId } = req.params;
  if (!PUBLIC_MEDIA_FOLDERS.has(folder)) {
    res.setHeader('Cache-Control', 'private, no-store');
  }
  if (PUBLIC_MEDIA_FOLDERS.has(folder)) {
    return next();
  }

  return requireAuth(req, res, async () => {
    if (folder === 'clients') {
      return res.status(404).json({ error: 'Imagem não encontrada.' });
    }
    if (req.user.role !== 'DEVELOPER' && req.user.unitId !== unitId) {
      return res.status(403).json({ error: 'Acesso negado a esta mídia.' });
    }
    if (req.user.role === 'NONE' && folder === 'wallpapers') {
      try {
        const pref = await prisma.userPreference.findUnique({ where: { userId: req.user.id }, select: { dayWallpaper: true, nightWallpaper: true } });
        const target = `wallpapers/${unitId}/${req.params.filename}`;
        if (![pref?.dayWallpaper, pref?.nightWallpaper].some(value => extractMediaKey(value, unitId) === target)) {
          return res.status(404).json({ error: 'Imagem não encontrada.' });
        }
      } catch {
        return res.status(500).json({ error: 'Não foi possível acessar a imagem.' });
      }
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
        : 'private, no-store'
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
