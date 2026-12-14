import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} from '@aws-sdk/client-s3';

export const ALLOWED_MEDIA_FOLDERS = new Set([
  'branding',
  'catalog',
  'stock',
  'team',
  'lost-found',
  'support',
  'wallpapers',
  'site',
  'clients'
]);

export const PUBLIC_MEDIA_FOLDERS = new Set([
  'branding',
  'site',
  'clients'
]);

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SAFE_UNIT_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_FILENAME_REGEX = /^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/;
const SAFE_PRIVATE_PDF_KEY_REGEX = /^private-resumes\/[a-zA-Z0-9_-]{1,64}\/[a-f0-9-]{36}\.pdf$/;
const DATA_IMAGE_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/;
const LOCAL_PRIVATE_ROOT = path.resolve(process.cwd(), '.local-storage');

let cachedClient = null;

export function isR2MediaConfigured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_MEDIA_ACCESS_KEY_ID &&
    process.env.R2_MEDIA_SECRET_ACCESS_KEY &&
    process.env.R2_MEDIA_BUCKET
  );
}

function getR2Client() {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_MEDIA_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_MEDIA_SECRET_ACCESS_KEY
      }
    });
  }
  return cachedClient;
}

export function resolvePublicMediaUrl(req, value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
    return trimmed;
  }

  if (trimmed.startsWith('/api/media/')) {
    const publicBase = String(process.env.PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
    if (publicBase) return `${publicBase}${trimmed}`;
    if (req) {
      const proto = req.headers?.['x-forwarded-proto']?.split(',')[0]?.trim() || req.protocol || 'https';
      const host = req.get?.('host');
      if (host) return `${proto}://${host}${trimmed}`;
    }
  }

  return trimmed;
}

export function extractMediaKey(value, expectedUnitId = null) {
  if (!value || typeof value !== 'string') return null;
  let trimmed = value.trim();

  const mediaIdx = trimmed.indexOf('/api/media/');
  if (mediaIdx !== -1) {
    trimmed = trimmed.slice(mediaIdx);
  }
  if (!trimmed.startsWith('/api/media/')) return null;

  const rawKey = trimmed.slice('/api/media/'.length);
  const parts = rawKey.split('/');
  if (parts.length !== 3) return null;

  const [folder, unitId, filename] = parts;
  if (
    !ALLOWED_MEDIA_FOLDERS.has(folder) ||
    !SAFE_UNIT_REGEX.test(unitId) ||
    !SAFE_FILENAME_REGEX.test(filename)
  ) {
    return null;
  }

  if (expectedUnitId && unitId !== expectedUnitId) {
    return null;
  }

  return `${folder}/${unitId}/${filename}`;
}

export async function deleteMediaKey(key) {
  if (!key || !isR2MediaConfigured()) return;
  try {
    await getR2Client().send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_MEDIA_BUCKET,
        Key: key
      })
    );
  } catch (error) {
    console.error(`[R2 Media] Erro ao remover objeto ${key}:`, error.message);
  }
}

export async function getMediaObject(key) {
  if (!isR2MediaConfigured()) {
    throw { status: 503, message: 'Armazenamento de mídia não configurado.' };
  }

  return getR2Client().send(
    new GetObjectCommand({
      Bucket: process.env.R2_MEDIA_BUCKET,
      Key: key
    })
  );
}

export async function uploadProcessedWebp({ buffer, unitId, folder }) {
  if (!ALLOWED_MEDIA_FOLDERS.has(folder) || !SAFE_UNIT_REGEX.test(String(unitId || ''))) {
    throw { status: 400, code: 'INVALID_STORAGE_TARGET', message: 'Destino de mídia inválido.' };
  }

  if (!isR2MediaConfigured()) {
    return {
      value: `data:image/webp;base64,${buffer.toString('base64')}`,
      uploadedKey: null
    };
  }

  const key = `${folder}/${unitId}/${crypto.randomUUID()}.webp`;
  const cacheControl = PUBLIC_MEDIA_FOLDERS.has(folder)
    ? 'public, max-age=31536000, immutable'
    : 'private, max-age=31536000, immutable';

  await getR2Client().send(
    new PutObjectCommand({
      Bucket: process.env.R2_MEDIA_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: 'image/webp',
      CacheControl: cacheControl
    })
  );

  return {
    value: `/api/media/${key}`,
    uploadedKey: key
  };
}

export async function uploadPrivateResume({ buffer, unitId }) {
  if (!SAFE_UNIT_REGEX.test(String(unitId || ''))) {
    throw { status: 400, code: 'INVALID_UNIT', message: 'Unidade inválida.' };
  }

  const key = `private-resumes/${unitId}/${crypto.randomUUID()}.pdf`;

  if (isR2MediaConfigured()) {
    await getR2Client().send(
      new PutObjectCommand({
        Bucket: process.env.R2_MEDIA_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: 'application/pdf',
        ContentDisposition: 'attachment',
        CacheControl: 'private, no-store'
      })
    );
    return { key, storedInR2: true };
  }

  if (process.env.NODE_ENV === 'production') {
    throw {
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
      message: 'Armazenamento seguro de currículos não configurado.'
    };
  }

  const localPath = path.join(LOCAL_PRIVATE_ROOT, key);
  await fs.mkdir(path.dirname(localPath), { recursive: true });
  await fs.writeFile(localPath, buffer);
  return { key, storedInR2: false };
}

export async function getPrivateResumeObject(key, expectedUnitId = null) {
  if (!key || !SAFE_PRIVATE_PDF_KEY_REGEX.test(key)) {
    throw { status: 400, message: 'Referência de currículo inválida.' };
  }
  if (expectedUnitId && !key.startsWith(`private-resumes/${expectedUnitId}/`)) {
    throw { status: 403, message: 'Acesso negado a este currículo.' };
  }

  if (isR2MediaConfigured()) {
    const obj = await getR2Client().send(
      new GetObjectCommand({
        Bucket: process.env.R2_MEDIA_BUCKET,
        Key: key
      })
    );
    return { kind: 'stream', body: obj.Body, contentLength: obj.ContentLength || null };
  }

  const localPath = path.join(LOCAL_PRIVATE_ROOT, key);
  const buffer = await fs.readFile(localPath);
  return { kind: 'buffer', body: buffer, contentLength: buffer.length };
}

export async function deletePrivateResumeKey(key) {
  if (!key || !SAFE_PRIVATE_PDF_KEY_REGEX.test(key)) return;
  if (isR2MediaConfigured()) {
    await deleteMediaKey(key);
    return;
  }
  try {
    await fs.unlink(path.join(LOCAL_PRIVATE_ROOT, key));
  } catch {
    return;
  }
}

export async function syncImageField({ incoming, existing = null, unitId, folder }) {
  if (!ALLOWED_MEDIA_FOLDERS.has(folder)) {
    throw { status: 400, message: 'Categoria de mídia inválida.' };
  }

  const existingKey = extractMediaKey(existing, unitId);

  if (incoming === null || incoming === undefined || String(incoming).trim() === '') {
    return {
      value: null,
      uploadedKey: null,
      oldKeyToDelete: existingKey
    };
  }

  const trimmed = String(incoming).trim();

  if (trimmed.startsWith('/api/media/')) {
    const incomingKey = extractMediaKey(trimmed, unitId);
    if (!incomingKey) {
      throw { status: 400, message: 'Referência de imagem inválida para esta unidade.' };
    }
    return {
      value: `/api/media/${incomingKey}`,
      uploadedKey: null,
      oldKeyToDelete: existingKey && existingKey !== incomingKey ? existingKey : null
    };
  }

  if (trimmed.startsWith('/assets/')) {
    return {
      value: trimmed,
      uploadedKey: null,
      oldKeyToDelete: existingKey
    };
  }

  const match = trimmed.match(DATA_IMAGE_REGEX);
  if (!match) {
    throw {
      status: 400,
      message: 'Formato de imagem inválido. Envie apenas PNG, JPG, WebP ou GIF.'
    };
  }

  const rawMime = match[1].toLowerCase();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext = MIME_TO_EXT[normalizedMime];
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw { status: 413, message: 'A imagem excede o limite máximo de 5 MB.' };
  }

  if (!isR2MediaConfigured()) {
    return {
      value: trimmed,
      uploadedKey: null,
      oldKeyToDelete: null
    };
  }

  const key = `${folder}/${unitId}/${crypto.randomUUID()}.${ext}`;
  const cacheControl = PUBLIC_MEDIA_FOLDERS.has(folder)
    ? 'public, max-age=31536000, immutable'
    : 'private, max-age=31536000, immutable';

  await getR2Client().send(
    new PutObjectCommand({
      Bucket: process.env.R2_MEDIA_BUCKET,
      Key: key,
      Body: buffer,
      ContentType: normalizedMime,
      CacheControl: cacheControl
    })
  );

  return {
    value: `/api/media/${key}`,
    uploadedKey: key,
    oldKeyToDelete: existingKey
  };
}