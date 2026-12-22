import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {
  clientAvatarAccess,
  encodePrivateClientAvatar,
  extractClientAvatarKey,
  formatClientAvatarForOwner,
  formatClientAvatarForStaff,
  readClientAvatar
} from './clientAvatar.service.js';
import { PUBLIC_MEDIA_FOLDERS, syncImageField, uploadProcessedWebp } from './storage.service.js';

const unitId = 'unit-a';
const clientId = '9ca234bc-9274-4d0f-952d-32f8565dae0a';
const file = 'f2c4f40a-a013-4fc3-84eb-688d5bac1469.webp';
const key = 'clients/' + unitId + '/' + file;
const oldAvatar = '/api/media/' + key;
const staffAvatar = '/api/media/team/' + unitId + '/' + file;

const image = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#447799' } }).webp().toBuffer();

test('new avatars are encoded as private inline image data and not public URLs', async () => {
  const value = encodePrivateClientAvatar(image);
  assert.match(value, /^data:image\/webp;base64,/);
  assert.equal(await formatClientAvatarForOwner({ unitId, avatarUrl: value }), value);
  assert.throws(() => encodePrivateClientAvatar(Buffer.from('not an image')));
  assert.equal(PUBLIC_MEDIA_FOLDERS.has('clients'), false);
  await assert.rejects(uploadProcessedWebp({ buffer: image, unitId, folder: 'clients' }), { status: 400 });
  await assert.rejects(syncImageField({ incoming: oldAvatar, unitId, folder: 'site' }), { status: 400 });
});

test('staff receives only the protected route, including legacy avatars and staff mirror photos', () => {
  const protectedUrl = '/api/media/client-avatar/' + unitId + '/' + clientId;
  assert.equal(formatClientAvatarForStaff(oldAvatar, unitId, clientId), protectedUrl);
  assert.equal(formatClientAvatarForStaff(staffAvatar, unitId, clientId), protectedUrl);
  assert.equal(formatClientAvatarForStaff(encodePrivateClientAvatar(image), unitId, clientId), protectedUrl);
  assert.equal(formatClientAvatarForStaff(oldAvatar, 'another-unit', clientId), null);
  assert.equal(formatClientAvatarForStaff('https://unknown.invalid/photo.webp', unitId, clientId), null);
});

test('customer owner receives legacy image data only through a scoped server read', async () => {
  const seen = [];
  const readObject = async (readKey) => {
    seen.push(readKey);
    return { ContentLength: image.length, Body: { transformToByteArray: async () => image } };
  };
  const owner = { unitId, avatarUrl: oldAvatar };
  assert.equal(await formatClientAvatarForOwner(owner, readObject), encodePrivateClientAvatar(image));
  assert.deepEqual(seen, [key]);
  assert.equal(await formatClientAvatarForOwner({ ...owner, unitId: 'other-unit' }, readObject), null);
  assert.equal(await formatClientAvatarForOwner({ ...owner, avatarUrl: 'https://example.invalid/photo.webp' }, readObject), null);
  assert.equal(await readClientAvatar(owner, async () => { throw Error('unavailable'); }), null);
});

test('legacy customer deletion cannot delete a staff profile photo or other unit object', () => {
  assert.equal(extractClientAvatarKey(oldAvatar, unitId), key);
  assert.equal(extractClientAvatarKey(staffAvatar, unitId), null);
  assert.equal(extractClientAvatarKey(oldAvatar, 'another-unit'), null);
  assert.equal(extractClientAvatarKey(oldAvatar), null);
});

test('only prescribed staff roles or active-visit terminals in the same unit may read avatars', () => {
  for (const role of ['RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER']) {
    assert.deepEqual(clientAvatarAccess({ role, unitId }, unitId), { requireOpenCheckIn: false });
  }
  for (const schedule of ['SELF_SERVICE', 'JUKEBOX']) {
    assert.deepEqual(clientAvatarAccess({ role: 'DEVELOPER', position: 'Sistema', schedule, unitId }, unitId), { requireOpenCheckIn: true });
  }
  assert.equal(clientAvatarAccess({ role: 'DEVELOPER', position: 'Sistema', schedule: 'CLIP_SCREEN', unitId }, unitId), null);
  for (const role of ['MARKETING', 'NONE', 'CLIENT', 'CONSUMPTION', 'ATTENDANT', 'BARMAN']) {
    assert.equal(clientAvatarAccess({ role, unitId }, unitId), null);
  }
  assert.equal(clientAvatarAccess({ role: 'DEVELOPER', unitId: 'another-unit' }, unitId), null);
  assert.equal(clientAvatarAccess(null, unitId), null);
});

test('oversized legacy objects are rejected without loading the full body', async () => {
  const owner = { unitId, avatarUrl: oldAvatar };
  let loaded = false;
  const fake = async () => ({
    ContentLength: 3000000,
    Body: { transformToByteArray: async () => { loaded = true; return image; } }
  });
  assert.equal(await readClientAvatar(owner, fake), null);
  assert.equal(loaded, false);
});