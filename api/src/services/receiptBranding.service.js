import sharp from 'sharp';

const maxLogoInput = 5 * 1024 * 1024;
const imageData = /^data:image\/(?:png|jpe?g|webp|gif);base64,([a-zA-Z0-9+/=]+)$/;

export function normalizeReceiptAddress(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') throw { status: 400, message: 'Informe um endereço válido.' };
  const lines = value.replace(/\r\n?/g, '\n').trim().split('\n').map((line) => line.trim());
  const address = lines.join('\n');
  if (lines.length > 2 || address.length > 191) {
    throw { status: 400, message: 'Use até duas linhas e 191 caracteres no endereço.' };
  }
  return address;
}

export async function prepareReceiptLogo(value) {
  const match = typeof value === 'string' ? value.match(imageData) : null;
  if (!match) throw { status: 400, message: 'Escolha uma imagem PNG, JPG, WebP ou GIF.' };
  if (match[1].length > Math.ceil(maxLogoInput / 3) * 4) {
    throw { status: 413, message: 'A logo excede o limite de 5 MB.' };
  }

  const input = Buffer.from(match[1], 'base64');
  if (input.length > maxLogoInput) throw { status: 413, message: 'A logo excede o limite de 5 MB.' };
  try {
    const image = sharp(input, { limitInputPixels: 32_000_000 });
    const { format } = await image.metadata();
    if (!['png', 'jpeg', 'webp', 'gif'].includes(format)) throw new Error('Unsupported logo');
    const output = await image.rotate().resize({ width: 384, height: 192, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer();
    return 'data:image/webp;base64,' + output.toString('base64');
  } catch {
    throw { status: 400, message: 'Não foi possível abrir a imagem. Exporte a logo como PNG ou JPG e tente de novo.' };
  }
}
