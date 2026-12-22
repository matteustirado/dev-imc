import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import express from 'express';
import { createOperationLimiter } from '../middlewares/rateLimitMiddleware.js';
import { createFixedWindowLimiter } from './fixedWindowLimiter.js';
import { createPublicEventHub } from '../services/publicEvents.service.js';

test('limiter por conta protege usuários da mesma rede sem bloquear um pelo outro', async (t) => {
  const app = express();
  app.use((req, _res, next) => {
    req.user = { id: req.get('x-test-account') };
    next();
  });
  app.get('/lookup', createOperationLimiter({ limit: 2 }), (_req, res) => res.sendStatus(204));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => { server.closeAllConnections?.(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/lookup`;
  const get = (id) => fetch(base, { headers: { 'x-test-account': id } });
  assert.equal((await get('a')).status, 204);
  assert.equal((await get('a')).status, 204);
  const denied = await get('a');
  assert.equal(denied.status, 429);
  assert.equal((await denied.json()).code, 'RATE_LIMITED');
  assert.equal((await get('b')).status, 204);
});

test('limiter por janela rejeita rajada e libera após expirar; mapa é limitado', () => {
  let time = 0;
  const permit = createFixedWindowLimiter({ limit: 2, windowMs: 100, maxKeys: 2, now: () => time });
  assert.equal(permit('a'), true);
  assert.equal(permit('a'), true);
  assert.equal(permit('a'), false);
  assert.equal(permit('b'), true);
  assert.equal(permit('c'), false);
  time = 101;
  assert.equal(permit('c'), true);
  assert.equal(permit('a'), true);
});

function response() {
  const res = new EventEmitter();
  res.statusCode = 200;
  res.headers = {};
  res.writes = [];
  res.setHeader = (key, value) => { res.headers[key] = value; };
  res.status = (status) => { res.statusCode = status; return res; };
  res.json = (data) => { res.body = data; return res; };
  res.write = (data) => { res.writes.push(data); return !res.slow; };
  res.destroy = () => { res.destroyed = true; res.emit('close'); };
  return res;
}

test('SSE limita concorrência por IP e total, liberando a vaga no encerramento', () => {
  const hub = createPublicEventHub({ maxClients: 2, maxPerIp: 1 });
  const a = response(), b = response(), c = response(), d = response();
  hub.register({ ip: '198.51.100.1' }, a);
  assert.match(a.writes[0], /event: connected/);
  hub.register({ ip: '198.51.100.1' }, b);
  assert.equal(b.statusCode, 429);
  assert.equal(b.headers['Retry-After'], '30');
  hub.register({ ip: '198.51.100.2' }, c);
  hub.register({ ip: '198.51.100.3' }, d);
  assert.equal(d.statusCode, 429);
  a.emit('close');
  const again = response();
  hub.register({ ip: '198.51.100.1' }, again);
  hub.broadcast('test');
  assert.match(again.writes[1], /site_updated/);
  assert.match(c.writes[1], /site_updated/);
  again.emit('close');
  c.emit('close');
});

test('SSE encerra conexão lenta e remove seus recursos', () => {
  const hub = createPublicEventHub({ maxClients: 1, maxPerIp: 1 });
  const a = response();
  hub.register({ ip: '198.51.100.4' }, a);
  a.slow = true;
  hub.broadcast();
  assert.equal(a.destroyed, true);
  const b = response();
  hub.register({ ip: '198.51.100.4' }, b);
  assert.equal(b.statusCode, 200);
  b.emit('close');
});
