import reportMetricsDb from './config/db.js';
import { startReportHealthSampler } from './services/reportMetrics.service.js';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import { Server } from 'socket.io';

import { initializeSocketServer } from './sockets/socketManager.js';
import { bindDjSocketServer, getDjSocketServer } from './services/dj/djNotifier.service.js';
import { noStoreCache } from './middlewares/authMiddleware.js';
import { createCookieWriteGuard } from './middlewares/requestIntegrity.js';
import mediaRoutes from './routes/media.routes.js';
import authRoutes from './routes/authRoutes.js';
import publicSiteRoutes from './routes/publicSite.routes.js';
import clientAuthRoutes from './routes/clientAuth.routes.js';
import clientAccountRoutes from './routes/clientAccount.routes.js';
import clientVouchersRoutes from './routes/clientVouchers.routes.js';
import clientsRoutes from './routes/clients.routes.js';
import marketingRoutes from './routes/marketing.routes.js';
import checkinRoutes from './routes/checkin.routes.js';
import shiftRoutes from './routes/shift.routes.js';
import systemRoutes from './routes/system.routes.js';
import stockRoutes from './routes/stock.routes.js';
import catalogRoutes from './routes/catalog.routes.js';
import lockersRoutes from './routes/lockers.routes.js';
import voucherRoutes from './routes/voucher.routes.js';
import returnRoutes from './routes/return.routes.js';
import consumptionRoutes from './routes/consumption.routes.js';
import checkoutRoutes from './routes/checkout.routes.js';
import closeRoutes from './routes/close.routes.js';
import teamRoutes from './routes/team.routes.js';
import lostFoundRoutes from './routes/lostFound.routes.js';
import operationalRoutes from './routes/operational.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import healthRoutes from './routes/health.routes.js';
import supportRoutes from './routes/support.routes.js';
import { developerTelemetry } from './services/developerTelemetry.service.js';
import chatRoutes from './routes/chat.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import clientBlockRoutes from './routes/clientBlock.routes.js';
import profileRoutes from './routes/profile.routes.js';
import solidesRoutes from './routes/solides.routes.js';
import hrRoutes from './routes/hr.routes.js';
import solidesSyncRoutes, { startSolidesSyncPolling } from './routes/solidesSync.routes.js';
import printerRoutes from './routes/printer.routes.js';
import directPrintRoutes from './routes/directPrint.routes.js';
import djRoutes from './routes/dj/index.js';
import { restoreGuestDjTimers } from './services/dj/conductor.service.js';

const isProd = process.env.NODE_ENV === 'production';

if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  console.error('[Startup Blocked] JWT_SECRET ausente ou menor que 32 caracteres em produção.');
  process.exit(1);
}

const rawOrigins = [
  process.env.FRONTEND_URL || 'http://localhost:5173',
  process.env.SITE_URL || (!isProd ? 'http://localhost:5174' : ''),
  process.env.CORS_ALLOWED_ORIGINS || ''
]
  .join(',')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = Array.from(new Set(rawOrigins));

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origem bloqueada pela política CORS.'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept-Language', 'X-Vortice-Tutorial-Account'],
  credentials: true
};

const app = express();
const server = http.createServer(app);

app.disable('x-powered-by');
app.set('trust proxy', 2);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);
app.use(cors(corsOptions));
app.use(cookieParser());

app.use('/api', createCookieWriteGuard([process.env.FRONTEND_URL || 'http://localhost:5173']));
app.use('/api', rateLimit({
  windowMs: 60000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skip: req => ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ||
    (Number(req.get('Content-Length') || 0) < 262144 && !req.get('Transfer-Encoding')),
  message: { error: 'Muitos envios de arquivos nesta rede. Tente novamente em um minuto.' }
}));

app.use('/api/media', mediaRoutes);
app.use('/api', noStoreCache);
app.use('/api', developerTelemetry.middleware);

const defaultJson = express.json({ limit: '512kb' });
const mediaJson = express.json({ limit: '10mb' });

const rawIo = new Server(server, {
  cors: corsOptions,
  maxHttpBufferSize: 1e6
});

const io = initializeSocketServer(rawIo);
bindDjSocketServer(io);
app.set('io', io);

app.use('/api/public', publicSiteRoutes);
app.use('/api/client-auth', defaultJson, clientAuthRoutes);
app.use('/api/client-account', clientAccountRoutes);
app.use('/api/client', defaultJson, clientVouchersRoutes);
app.use('/api/marketing', marketingRoutes);

app.use('/api/system', mediaJson, systemRoutes);
app.use('/api/dj', mediaJson, djRoutes);
app.use('/api/stock', mediaJson, stockRoutes);
app.use('/api/catalog', mediaJson, catalogRoutes);
app.use('/api/team', mediaJson, teamRoutes);
app.use('/api/lost-found', mediaJson, lostFoundRoutes);
app.use('/api/support', mediaJson, supportRoutes);
app.use('/api/profile', mediaJson, profileRoutes);
app.use('/api/solides', defaultJson, solidesRoutes);
app.use('/api/hr', defaultJson, hrRoutes);
app.use('/api/solides-sync', express.json({ limit: '128kb' }), solidesSyncRoutes);

app.use('/api/health', defaultJson, healthRoutes);

app.post('/internal/dj/force-update', (req, res) => {
  const remote = req.socket?.remoteAddress || '';
  const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  if (!isLoopback || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const djIo = getDjSocketServer();
  const sockets = djIo?.raw?.sockets?.sockets;
  let notified = 0;

  if (sockets) {
    for (const sock of sockets.values()) {
      if (sock.isDjDisplay) {
        sock.emit('dj_display_force_update', {
          requestedAt: new Date().toISOString()
        });
        notified += 1;
      }
    }
  }

  return res.json({ ok: true, notified });
});

app.use('/api/auth', defaultJson, authRoutes);
app.use('/api/clients', defaultJson, clientsRoutes);
app.use('/api/checkin', defaultJson, checkinRoutes);
app.use('/api/shifts', defaultJson, shiftRoutes);
app.use('/api/lockers', defaultJson, lockersRoutes);
app.use('/api/vouchers', defaultJson, voucherRoutes);
app.use('/api/returns', defaultJson, returnRoutes);
app.use('/api/consumption', defaultJson, consumptionRoutes);
app.use('/api/checkout', defaultJson, checkoutRoutes);
app.use('/api/close', defaultJson, closeRoutes);
app.use('/api/operational', defaultJson, operationalRoutes);
app.use('/api/reports', defaultJson, reportsRoutes);
app.use('/api/chat', defaultJson, chatRoutes);
app.use('/api/notifications', defaultJson, notificationRoutes);
app.use('/api/client-blocks', defaultJson, clientBlockRoutes);
app.use('/api/printer/direct', defaultJson, directPrintRoutes);
app.use('/api/printer', defaultJson, printerRoutes);

app.use((err, _req, res, next) => {
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'O tamanho da requisição excede o limite permitido.' });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Corpo JSON inválido.' });
  }
  if (err?.message === 'Origem bloqueada pela política CORS.') {
    return res.status(403).json({ error: err.message });
  }
  return next(err);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  startSolidesSyncPolling();
  if(isProd) startReportHealthSampler(reportMetricsDb);
  restoreGuestDjTimers().catch(err => console.error('[DJ Guest Recovery]', err));
  console.log(`🚀 API rodando na porta ${PORT}`);
});
