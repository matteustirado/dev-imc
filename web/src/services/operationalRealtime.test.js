import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import test from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { reportQueryKey, subscribeOperationalRealtime } from './operationalRealtime.js';

const require = createRequire(process.env.VORTICE_API_PACKAGE || new URL('../../../api/package.json', import.meta.url));
const { Server } = require('socket.io');

test('updates a second terminal without focus and preserves separation by unit', { timeout: 12000 }, async (t) => {
  const server = createServer();
  const hub = new Server(server);
  hub.on('connection', (connection) => connection.join('unit:a'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const sender = io(origin, { autoConnect: false, transports: ['websocket'] });
  const receiver = io(origin, { autoConnect: false, transports: ['websocket'] });
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = new EventTarget();
  page.visibilityState = 'hidden';
  const unsubscribe = subscribeOperationalRealtime({ socket: receiver, queryClient: cache, unitId: 'a', page });
  t.after(async () => {
    unsubscribe();
    sender.disconnect();
    receiver.disconnect();
    cache.clear();
    await hub.close();
  });
  const connected = Promise.all([once(sender, 'connect'), once(receiver, 'connect')]);
  sender.connect();
  receiver.connect();
  await connected;
  assert.notEqual(sender.id, receiver.id);
  let entries = 0;
  let revenue = 0;
  let closed = false;
  const historyKey = ['operational-history', 'a', 'ALL', ''];
  const otherUnitKey = ['operational-history', 'b', 'ALL', ''];
  const revenueKey = reportQueryKey('a', 'fin_dre', 'today');
  const closeKey = reportQueryKey('a', 'fin_auditoria', 'today');
  cache.setQueryData(otherUnitKey, 42);
  const makeObserver = (queryKey, read) => {
    cache.setQueryData(queryKey, read());
    return new QueryObserver(cache, { queryKey, queryFn: async () => read(), staleTime: Infinity });
  };
  const history = makeObserver(historyKey, () => entries);
  const sales = makeObserver(revenueKey, () => revenue);
  const closure = makeObserver(closeKey, () => closed);
  const subscriptions = [history, sales, closure].map((observer) => observer.subscribe(() => {}));
  t.after(() => subscriptions.forEach((remove) => remove()));

  const observations = new EventEmitter();
  function emitAndObserve(event, observer, value, unitId = 'a') {
    const started = performance.now();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { stop(); reject(new Error(event + ' did not refresh within 2 seconds')); }, 2000);
      const stop = observer.subscribe((result) => {
        if (result.data !== value) return;
        clearTimeout(timer);
        stop();
        observations.emit('observed', performance.now() - started);
        resolve();
      });
      hub.to('unit:a').emit(event, { unitId });
    });
  }

  const elapsed = [];
  observations.on('observed', (duration) => elapsed.push(Math.round(duration)));
  entries = 1;
  await emitAndObserve('new_checkin', history, 1);
  revenue = 30;
  await emitAndObserve('checkout_completed', sales, 30);
  entries = 3;
  await emitAndObserve('return_reopened', history, 3);
  closed = true;
  await emitAndObserve('shift_closed', closure, true);
  assert.equal(cache.getQueryState(otherUnitKey).isInvalidated, false);
  assert.equal(page.visibilityState, 'hidden');
  t.diagnostic('Local socket → query update (ms): ' + elapsed.join(', '));
});

test('visibility and reconnect recover missed updates, and a different unit never invalidates them', () => {
  const socket = new EventEmitter();
  const page = new EventTarget();
  const invalidations = [];
  const queryClient = { invalidateQueries: ({ queryKey }) => invalidations.push(queryKey) };
  const unsubscribe = subscribeOperationalRealtime({ socket, queryClient, unitId: 'a', page });
  socket.emit('checkout_completed', { unitId: 'b' });
  assert.deepEqual(invalidations, []);
  socket.emit('returns_updated', { unitId: 'b' });
  assert.deepEqual(invalidations, []);
  socket.emit('returns_updated', { unitId: 'a' });
  assert.deepEqual(invalidations, [['eligible-returns', 'a'], ['operational-summary', 'a'], ['reports', 'a', 'port_return']]);
  invalidations.length = 0;
  socket.emit('cash_movements_updated', { unitId: 'a' });
  assert.deepEqual(invalidations, [['close-shift-data', 'a'], ['reports', 'a', 'fin_dre'], ['reports', 'a', 'fin_sangrias']]);
  invalidations.length = 0;
  page.visibilityState = 'hidden';
  page.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(invalidations, []);
  socket.emit('connect');
  assert.ok(invalidations.some((key) => key.join(':') === 'operational-history:a'));
  invalidations.length = 0;
  page.visibilityState = 'visible';
  page.dispatchEvent(new Event('visibilitychange'));
  assert.ok(invalidations.some((key) => key.join(':') === 'reports:a:fin_auditoria'));
  invalidations.length = 0;
  unsubscribe();
  socket.emit('new_checkin', { unitId: 'a' });
  page.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(invalidations, []);
});
