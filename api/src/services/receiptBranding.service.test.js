import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { normalizeReceiptAddress, prepareReceiptLogo } from './receiptBranding.service.js';

test('address preserves two lines and rejects values that overflow the existing field', () => {
  assert.equal(normalizeReceiptAddress(' Rua do Teste, 1 \r\n Bairro · Cidade - UF '), 'Rua do Teste, 1\nBairro · Cidade - UF');
  assert.equal(normalizeReceiptAddress('Endereço antigo'), 'Endereço antigo');
  assert.equal(normalizeReceiptAddress(undefined), undefined);
  assert.throws(() => normalizeReceiptAddress('1\n2\n3'), { status: 400 });
  assert.throws(() => normalizeReceiptAddress('x'.repeat(192)), { status: 400 });
});

test('receipt logo is converted locally to compact WebP', async () => {
  const png = await sharp({ create: { width: 820, height: 360, channels: 4, background: '#22448880' } }).png().toBuffer();
  const value = await prepareReceiptLogo('data:image/png;base64,' + png.toString('base64'));
  const result = await sharp(Buffer.from(value.split(',')[1], 'base64')).metadata();
  assert.equal(result.format, 'webp');
  assert.equal(result.width, 384);
  assert.equal(result.hasAlpha, true);
  await assert.rejects(prepareReceiptLogo('data:image/png;base64,AAAA'), { status: 400 });
  await assert.rejects(prepareReceiptLogo('data:image/svg+xml;base64,AAAA'), { status: 400 });
});
