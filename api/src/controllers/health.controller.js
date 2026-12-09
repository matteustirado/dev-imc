import crypto from 'crypto';
import prisma from '../config/db.js';

export const getLive = (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
};

export const getReady = async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const start = performance.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Math.max(1, Math.round(performance.now() - start));

    return res.status(200).json({
      status: 'ready',
      database: 'connected',
      dbLatencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Healthcheck DB falhou:', error);
    return res.status(503).json({
      status: 'unavailable',
      database: 'disconnected',
      error: 'Banco de dados indisponível.',
      timestamp: new Date().toISOString()
    });
  }
};

export const getSpeedTestPayload = (req, res) => {
  const requested = parseInt(req.query.bytes, 10) || 524288;
  const safeBytes = Math.min(2097152, Math.max(65536, requested));
  const payload = crypto.randomBytes(safeBytes);

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(payload.length));
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');

  return res.status(200).send(payload);
};