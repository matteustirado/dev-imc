import sharp from 'sharp';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const MAX_SITE_IMAGE_BYTES = 5 * 1024 * 1024;

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-

const FORBIDDEN_PDF_TOKENS = [
  { name: '/JavaScript', regex: /\/JavaScript(?![A-Za-z0-9])/i },
  { name: '/JS', regex: /\/JS(?![A-Za-z0-9])/i },
  { name: '/Launch', regex: /\/Launch(?![A-Za-z0-9])/i },
  { name: '/RichMedia', regex: /\/RichMedia(?![A-Za-z0-9])/i },
  { name: '/XFA', regex: /\/XFA(?![A-Za-z0-9])/i },
  { name: '/EmbeddedFile', regex: /\/EmbeddedFile(?![A-Za-z0-9])/i }
];

export function validatePdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PDF',
      message: 'O arquivo PDF do currículo é obrigatório.'
    };
  }

  if (buffer.length > MAX_RESUME_BYTES) {
    return {
      ok: false,
      status: 413,
      code: 'FILE_TOO_LARGE',
      message: 'O currículo excede o limite máximo de 5 MB.'
    };
  }

  if (buffer.length < 10 || !buffer.subarray(0, 5).equals(PDF_MAGIC)) {
    return {
      ok: false,
      status: 422,
      code: 'INVALID_PDF',
      message: 'O arquivo enviado não é um PDF válido.'
    };
  }

  const rawLatin1 = buffer.toString('latin1');
  if (!rawLatin1.includes('%%EOF')) {
    return {
      ok: false,
      status: 422,
      code: 'INVALID_PDF',
      message: 'O arquivo PDF está corrompido ou incompleto.'
    };
  }

  for (const rule of FORBIDDEN_PDF_TOKENS) {
    if (rule.regex.test(rawLatin1)) {
      return {
        ok: false,
        status: 422,
        code: 'UNSAFE_PDF',
        message: 'O PDF contém conteúdo ativo não permitido (scripts ou arquivos embutidos).'
      };
    }
  }

  return { ok: true };
}

export function detectAllowedImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export async function processAvatarBufferToWebp(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw { status: 400, code: 'INVALID_IMAGE', message: 'Envie uma imagem válida para o avatar.' };
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw { status: 413, code: 'FILE_TOO_LARGE', message: 'O avatar excede o limite máximo de 2 MB.' };
  }

  const detectedMime = detectAllowedImageMime(buffer);
  if (!detectedMime) {
    throw {
      status: 422,
      code: 'INVALID_IMAGE_FORMAT',
      message: 'Formato inválido. Envie apenas imagens JPEG, PNG ou WebP.'
    };
  }

  try {
    // Re-encode remove metadados EXIF/GPS e força proporção 1:1 256x256
    return await sharp(buffer, { failOnError: true })
      .rotate()
      .resize(256, 256, { fit: 'cover', position: 'centre' })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw {
      status: 422,
      code: 'INVALID_IMAGE',
      message: 'Não foi possível processar a imagem enviada.'
    };
  }
}

export async function processSiteImageBufferToWebp(buffer, { maxWidth = 1920, quality = 82 } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw { status: 400, code: 'INVALID_IMAGE', message: 'Envie uma imagem válida.' };
  }
  if (buffer.length > MAX_SITE_IMAGE_BYTES) {
    throw { status: 413, code: 'FILE_TOO_LARGE', message: 'A imagem excede o limite máximo de 5 MB.' };
  }

  const detectedMime = detectAllowedImageMime(buffer);
  if (!detectedMime) {
    throw {
      status: 422,
      code: 'INVALID_IMAGE_FORMAT',
      message: 'Formato inválido. Envie apenas imagens JPEG, PNG ou WebP.'
    };
  }

  try {
    return await sharp(buffer, { failOnError: true })
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
  } catch {
    throw {
      status: 422,
      code: 'INVALID_IMAGE',
      message: 'Não foi possível processar a imagem enviada.'
    };
  }
}