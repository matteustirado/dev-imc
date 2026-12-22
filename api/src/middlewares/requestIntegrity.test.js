import assert from 'node:assert/strict';
import test from 'node:test';
import { createCookieWriteGuard } from './requestIntegrity.js';

const front = 'https://app.example.test';
const guard = createCookieWriteGuard([front + '/']);

function check({ method = 'POST', path = '/checkout', headers = {}, cookie = true } = {}) {
  let passed = false;
  let response;
  const req = { method, path, cookies: cookie ? { token: 'session' } : {}, get: name => headers[name] };
  const res = { status(code) { response = code; return this; }, json() {} };
  guard(req, res, () => { passed = true; });
  return passed ? 'next' : response;
}

test('permite gravações da origem do painel e leitura autenticada', () => {
  assert.equal(check({ headers: { Origin: front, 'Sec-Fetch-Site': 'same-origin' } }), 'next');
  assert.equal(check({ headers: { Referer: front + '/dashboard' } }), 'next');
  assert.equal(check({ headers: { 'Sec-Fetch-Site': 'same-origin' } }), 'next');
  assert.equal(check({ method: 'GET' }), 'next');
});

test('bloqueia origem externa, origem nula, subdomínio diferente e ausência de evidência', () => {
  for (const origin of ['https://evil.example', 'null', 'https://site.example.test', front + '.evil.example']) {
    assert.equal(check({ headers: { Origin: origin } }), 403);
  }
  assert.equal(check({ headers: { Origin: front, 'Sec-Fetch-Site': 'cross-site' } }), 403);
  assert.equal(check(), 403);
  assert.equal(check({ headers: { 'Sec-Fetch-Site': 'same-site' } }), 403);
});

test('preserva portal público, autenticação Bearer e clientes nativos sem cookie', () => {
  for (const path of ['/public/contact', '/client-auth/login', '/client-account/profile', '/client/vouchers']) {
    assert.equal(check({ path, headers: { Origin: 'https://site.example.test' } }), 'next');
  }
  assert.equal(check({ path: '/clients/private', headers: { Origin: 'https://site.example.test' } }), 403);
  assert.equal(check({ path: '/printer/direct/next', cookie: false }), 'next');
  assert.equal(check({ path: '/auth/login', cookie: false, headers: { Origin: front } }), 'next');
  assert.equal(check({ path: '/auth/login', cookie: false, headers: { Origin: 'https://evil.example' } }), 403);
});

test('integração Express: bloqueia gravação por cookie antes de acessar controlador', async (t) => {
  const { default: express } = await import('express');
  const { default: cookieParser } = await import('cookie-parser');
  const app = express();
  app.use(cookieParser());
  app.use('/api', guard);
  app.post('/api/checkout', (_req, res) => res.sendStatus(204));
  app.post('/api/client-account/avatar', (_req, res) => res.sendStatus(204));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, origin) => fetch(base + path, { method: 'POST', headers: { Cookie: 'token=simulada', Origin: origin } });
  assert.equal((await post('/api/checkout', 'https://site.example.test')).status, 403);
  assert.equal((await post('/api/checkout', front)).status, 204);
  assert.equal((await post('/api/client-account/avatar', 'https://site.example.test')).status, 204);
});
