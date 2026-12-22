import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_SESSION_TTL_MS, clientSessionCookieName, clientSessionCookieOptions, createClientSession,
  resolveClientSession, revokeClientSession, resolveClientCredential, sessionTokenHash, portalWriteOriginAllowed
} from './clientSession.service.js';

function fakeDb() {
  const records = [];
  const client = { id: 'client', unitId: 'unit', password: 'ordinary-hash', email: 'person@example.invalid', mirrorStaffUserId: null };
  const staff = { id: 'staff', unitId: 'unit', password: 'current-staff-hash', isActive: true, role: 'ADMIN' };
  const db = {
    records, client, staff, deletedStaff: false,
    user: { findUnique: async ({ where }) => !db.deletedStaff && where.id === staff.id ? { ...staff } : null },
    clientPortalSession: {
      deleteMany: async ({ where }) => {
        for (let i = records.length - 1; i >= 0; i--) {
          const x = records[i];
          if (where.tokenHash === x.tokenHash || (where.clientId === x.clientId && x.expiresAt <= where.expiresAt?.lte)) records.splice(i, 1);
        }
      },
      create: async ({ data }) => records.push({ ...data, id: String(records.length + 1) }),
      findUnique: async ({ where }) => {
        const row = records.find(x => x.tokenHash === where.tokenHash);
        return row ? { ...row, client: { ...client } } : null;
      }
    },
    $transaction: fn => fn(db)
  };
  return db;
}

test('cookie is host-only, HttpOnly, Secure and Strict in production', () => {
  assert.equal(clientSessionCookieName(true), '__Host-vortice_portal');
  assert.deepEqual(clientSessionCookieOptions(true), { httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
  assert.notEqual(clientSessionCookieName(false), clientSessionCookieName(true));
});

test('opaque token is hashed at rest, expires and is independently revocable', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-22T05:00:00Z');
  const token = await createClientSession(db, db.client, db.client.password, null, now);
  assert.notEqual(db.records[0].tokenHash, token);
  assert.equal(db.records[0].tokenHash, sessionTokenHash(token));
  assert.equal((await resolveClientSession(db, token, now)).client.id, db.client.id);
  assert.equal(await resolveClientSession(db, token + 'x', now), null);
  assert.equal(await resolveClientSession(db, token, new Date(now.getTime() + CLIENT_SESSION_TTL_MS)), null);
  const other = await createClientSession(db, db.client, db.client.password, null, now);
  await revokeClientSession(db, token);
  assert.equal(await resolveClientSession(db, token, now), null);
  assert.ok(await resolveClientSession(db, other, now));
});

test('new login invalidates prior browser token, password change invalidates all old credentials', async () => {
  const db = fakeDb();
  const first = await createClientSession(db, db.client, db.client.password);
  const second = await createClientSession(db, db.client, db.client.password, first);
  assert.equal(await resolveClientSession(db, first), null);
  assert.ok(await resolveClientSession(db, second));
  db.client.password = 'new-hash';
  assert.equal(await resolveClientSession(db, second), null);
});

test('mirrors use current staff credential and deny old, inactive, removed and foreign staff', async () => {
  const db = fakeDb();
  db.client.mirrorStaffUserId = db.staff.id;
  db.client.password = 'previous-staff-hash';
  assert.equal(await resolveClientCredential(db, db.client), db.staff.password);
  const old = await createClientSession(db, db.client, db.client.password);
  assert.equal(await resolveClientSession(db, old), null);
  const valid = await createClientSession(db, db.client, db.staff.password);
  assert.ok(await resolveClientSession(db, valid));
  db.staff.isActive = false;
  assert.equal(await resolveClientSession(db, valid), null);
  db.staff.isActive = true;
  db.staff.role = 'NONE';
  assert.equal(await resolveClientSession(db, valid), null);
  db.staff.role = 'ADMIN';
  db.staff.unitId = 'other-unit';
  assert.equal(await resolveClientSession(db, valid), null);
  db.staff.unitId = 'unit';
  db.staff.password = 'new-staff-hash';
  assert.equal(await resolveClientSession(db, valid), null);
  db.deletedStaff = true;
  assert.equal(await resolveClientCredential(db, db.client), null);
  db.client.mirrorStaffUserId = null;
  db.client.email = 'orphan@staff.vortice.local';
  assert.equal(await resolveClientCredential(db, db.client), null);
});

test('portal mutation accepts only exact same origin and never sibling domains', () => {
  const base = { method: 'POST', origin: 'https://ipanemamensclub.rio', host: 'ipanemamensclub.rio', fetchSite: 'same-origin', production: true };
  assert.equal(portalWriteOriginAllowed(base), true);
  assert.equal(portalWriteOriginAllowed({ ...base, origin: 'https://app.ipanemamensclub.rio' }), false);
  assert.equal(portalWriteOriginAllowed({ ...base, fetchSite: 'same-site' }), false);
  assert.equal(portalWriteOriginAllowed({ ...base, origin: null }), false);
  assert.equal(portalWriteOriginAllowed({ ...base, origin: 'http://ipanemamensclub.rio' }), false);
  assert.equal(portalWriteOriginAllowed({ ...base, origin: 'null' }), false);
  assert.equal(portalWriteOriginAllowed({ method: 'GET' }), true);
  assert.equal(portalWriteOriginAllowed({ method: 'PATCH', origin: 'http://localhost:5174', host: 'localhost:5174', production: false }), true);
});
