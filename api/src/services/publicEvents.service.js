import { getClientIp } from '../middlewares/rateLimitMiddleware.js';

const HEARTBEAT_INTERVAL_MS = 25000;
const MAX_PUBLIC_EVENT_CLIENTS = 750;
const MAX_PUBLIC_EVENT_CLIENTS_PER_IP = 25;

export function createPublicEventHub({ maxClients = MAX_PUBLIC_EVENT_CLIENTS, maxPerIp = MAX_PUBLIC_EVENT_CLIENTS_PER_IP, heartbeatMs = HEARTBEAT_INTERVAL_MS } = {}) {
  const clients = new Set();
  const countsByIp = new Map();

  function register(req, res) {
    const ip = getClientIp(req);
    if (clients.size >= maxClients || (countsByIp.get(ip) || 0) >= maxPerIp) {
      res.setHeader('Retry-After', '30');
      return res.status(429).json({ code: 'RATE_LIMITED', message: 'Limite de conexões em tempo real atingido. Tente novamente em instantes.' });
    }

    let heartbeat;
    const client = { res, write, close };
    function cleanup() {
      if (!clients.delete(client)) return;
      clearInterval(heartbeat);
      const remaining = (countsByIp.get(ip) || 1) - 1;
      if (remaining) countsByIp.set(ip, remaining);
      else countsByIp.delete(ip);
    }
    function close() {
      cleanup();
      res.destroy();
    }
    function write(payload) {
      try {
        if (!res.write(payload)) close();
      } catch {
        close();
      }
    }

    clients.add(client);
    countsByIp.set(ip, (countsByIp.get(ip) || 0) + 1);
    res.once('close', cleanup);
    res.once('error', cleanup);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    write(`event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
    if (clients.has(client)) {
      heartbeat = setInterval(() => write(`: ping ${Date.now()}\n\n`), heartbeatMs);
      heartbeat.unref?.();
    }
  }

  function broadcast(scope = 'all') {
    if (!clients.size) return;
    const payload = `event: site_updated\ndata: ${JSON.stringify({ scope, ts: Date.now() })}\n\n`;
    for (const client of clients) client.write(payload);
  }

  return { register, broadcast };
}

const hub = createPublicEventHub();

export function registerPublicEventClient(req, res) {
  return hub.register(req, res);
}

export function broadcastPublicSiteUpdate(scope = 'all') {
  hub.broadcast(scope);
}
