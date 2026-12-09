import crypto from 'crypto';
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
  'wallpapers'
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
const DATA_IMAGE_REGEX = /^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/;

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

export function extractMediaKey(value, expectedUnitId = null) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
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
  const cacheControl =
    folder === 'branding'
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