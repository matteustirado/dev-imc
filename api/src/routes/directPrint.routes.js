import { Router } from 'express';
import { printDeviceFailureLimiter, printDeviceLimiter } from '../middlewares/rateLimitMiddleware.js';
import { randomBytes, createHash } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import sharp from 'sharp';
import prisma from '../config/db.js';
import { readClosePrintGrant } from '../services/closePrintGrant.service.js';
import { requireAuth, requireRoles } from '../middlewares/authMiddleware.js';
import { choosePrinter, claimOne, printerAvailable, printState, QUEUE_MS } from '../services/directPrint.service.js';

const router = Router();
const manager = requireRoles('ADMIN', 'DEVELOPER');
const staff = requireRoles('RECEPTION', 'SUPERVISOR', 'ADMIN', 'DEVELOPER');
const id = z.string().uuid();
const token = z.string().regex(/^[a-f0-9]{64}$/);
const label = z.string().trim().min(2).max(70).regex(/^[^\u0000-\u001f\u007f]+$/);
const width = z.union([z.literal(58), z.literal(80)]);
const clean = (schema, value) => {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw Object.assign(new Error('Dados de impressão inválidos.'), { status: 400 });
  return parsed.data;
};
const hash = (v) => createHash('sha256').update(v).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });
const handle = (f) => async (req, res) => {
  try { return await f(req, res); }
  catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('[direct-print]', error.code || error.name);
    return res.status(500).json({ error: 'Não foi possível concluir o pedido de impressão.' });
  }
};

router.get('/enabled', requireAuth, (_req, res) => res.json({ enabled: process.env.STAFF_DIRECT_PRINT_ENABLED === 'true' }));
router.use((_req, res, next) => process.env.STAFF_DIRECT_PRINT_ENABLED === 'true' ? next() : res.sendStatus(404));

const stationView = { id:true, browserId:true, label:true, paperWidth:true, lastSeenAt:true, ready:true, enabled:true, tokenHash:true };

async function routing(unitId, browserId) {
  const [cfg, stations] = await Promise.all([
    prisma.directPrintConfig.findUnique({ where: { unitId }, select: { mainStationId:true } }),
    prisma.directPrintStation.findMany({ where: { unitId, enabled:true }, select: stationView })
  ]);
  return {
    mainStationId: cfg?.mainStationId || null,
    everConfigured: Boolean(cfg || stations.some((station) => station.tokenHash && browserId && station.browserId === browserId)),
    stations,
    ...choosePrinter(stations, browserId, cfg?.mainStationId)
  };
}

router.post('/enroll', rateLimit({ limit: 12, windowMs: 15 * 60 * 1000 }), handle(async (req, res) => {
  const { pairingCode } = clean(z.object({ pairingCode:token }).strict(), req.body);
  const bearer = randomBytes(32).toString('hex');
  const pairingHash = hash(pairingCode);
  const station = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const record = await tx.directPrintStation.findUnique({ where: { pairingHash }, select: { id:true, paperWidth:true, label:true } });
    if (!record) return null;
    const updated = await tx.directPrintStation.updateMany({
      where: { id:record.id, enabled:true, pairingHash, pairingExpiresAt:{ gt:now }, unit:{ isActive:true } },
      data: { tokenHash:hash(bearer), pairingHash:null, pairingExpiresAt:null }
    });
    return updated.count === 1 ? record : null;
  });
  if (!station) throw fail(401, 'Código inválido, expirado ou já utilizado.');
  return res.json({ token:bearer, paperWidth:station.paperWidth, label:station.label });
}));

async function device(req) {
  const value = clean(token, req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]);
  const station = await prisma.directPrintStation.findUnique({
    where: { tokenHash:hash(value) }, select: { id:true, unitId:true, enabled:true, tokenHash:true, unit:{ select:{isActive:true} } }
  });
  if (!station?.enabled || !station.unit.isActive) throw fail(401, 'Conector desvinculado.');
  return station;
}

const requirePrintDevice = (req, res, next) => handle(async () => {
  req.printStation = await device(req);
  next();
})(req, res);

router.post('/next', printDeviceFailureLimiter, requirePrintDevice, printDeviceLimiter, handle(async (req, res) => {
  const station = req.printStation;
  const { ready } = clean(z.object({ready:z.boolean()}).strict(), req.body);
  const now = new Date();
  const poll = await prisma.directPrintStation.updateMany({
    where: { id:station.id, enabled:true, tokenHash:station.tokenHash },
    data: { lastSeenAt:now, ready }
  });
  if (poll.count !== 1) throw fail(401, 'Conector desvinculado.');
  await prisma.directPrintJob.updateMany({
    where: { stationId:station.id, status:'QUEUED', expiresAt:{ lte:now } },
    data: { status:'EXPIRED', payload:null }
  });
  if (!ready) return res.sendStatus(204);
  const job = await claimOne(prisma, station.id, now);
  if (!job) return res.sendStatus(204);
  res.set('X-Print-Job', job.id);
  return res.type('png').send(Buffer.from(job.payload));
}));

router.post('/jobs/:id/result', printDeviceFailureLimiter, requirePrintDevice, printDeviceLimiter, handle(async (req, res) => {
  const station = req.printStation;
  const jobId = clean(id, req.params.id);
  const { result } = clean(z.object({ result:z.enum(['SPOOLED','REJECTED','UNKNOWN']) }).strict(), req.body);
  const update = await prisma.directPrintJob.updateMany({
    where: { id:jobId, stationId:station.id, status:'CLAIMED' },
    data: { status:result }
  });
  if (update.count !== 1) {
    const existing = await prisma.directPrintJob.findFirst({ where: { id:jobId, stationId:station.id }, select:{status:true} });
    if (existing?.status !== result) throw fail(404, 'Trabalho não localizado.');
  }
  return res.sendStatus(204);
}));

const printAuth = (req, res, next) => {
  const bearer = req.get('Authorization');
  if (!bearer) return requireAuth(req, res, () => staff(req, res, next));
  const grant = readClosePrintGrant(bearer.match(/^Bearer (.+)$/)?.[1]);
  if (!grant) return res.status(403).json({ error:'Autorização de impressão do fechamento expirada.' });
  req.printGrant = grant;
  req.user = { id:grant.actorId, unitId:grant.unitId };
  return next();
};

router.get('/destination', printAuth, handle(async (req, res) => {
  const browserId = clean(id.optional(), req.query.browserId);
  const { mode, printer, everConfigured } = await routing(req.user.unitId, browserId);
  const activeMode = mode === 'offline' && !everConfigured ? 'legacy' : mode;
  return res.json({ mode:activeMode, printer:printer && { id:printer.id, label:printer.label, paperWidth:printer.paperWidth } });
}));

router.get('/stations', requireAuth, manager, handle(async (req, res) => {
  const { stations, mainStationId } = await routing(req.user.unitId);
  return res.json({
    mainStationId,
    stations:stations.map(({ id, label, paperWidth, lastSeenAt, ready, enabled }) => ({
      id, label, paperWidth, online:printerAvailable({ lastSeenAt, ready, enabled }, new Date())
    }))
  });
}));

router.post('/stations', requireAuth, manager, handle(async (req, res) => {
  const config = clean(z.object({ browserId:id, label, paperWidth:width }).strict(), req.body);
  const code = randomBytes(32).toString('hex');
  const expiry = new Date(Date.now() + 10 * 60 * 1000);
  const station = await prisma.$transaction(async (tx) => {
    const current = await tx.directPrintStation.findUnique({
      where:{ unitId_browserId:{ unitId:req.user.unitId, browserId:config.browserId } },
      select:{ id:true, enabled:true, tokenHash:true, label:true }
    });
    if (current?.enabled && current.tokenHash) throw fail(409, 'Desvincule o conector atual antes de parear novamente.');
    const data = { ...config, enabled:true, ready:false, lastSeenAt:null, tokenHash:null, pairingHash:hash(code), pairingExpiresAt:expiry };
    const paired = await tx.directPrintStation.upsert({
      where:{ unitId_browserId:{ unitId:req.user.unitId, browserId:config.browserId } },
      create:{ unitId:req.user.unitId, ...data },
      update:data,
      select:{ id:true }
    });
    await tx.auditEvent.create({ data:{ unitId:req.user.unitId, actorId:req.user.id, action:'PRINT_PAIRING_CREATED', entityType:'DirectPrintStation', entityId:paired.id } });
    return paired;
  }, { isolationLevel:'Serializable' });
  return res.status(201).json({ stationId:station.id, pairingCode:code, expiresAt:expiry });
}));

router.put('/main', requireAuth, manager, handle(async (req, res) => {
  const { stationId } = clean(z.object({ stationId:id.nullable() }).strict(), req.body);
  const { unitId, id:actorId } = req.user;
  await prisma.$transaction(async (tx) => {
    if (stationId && !await tx.directPrintStation.findFirst({ where: { id:stationId, unitId, enabled:true, tokenHash:{not:null} }, select:{id:true} })) {
      throw fail(404, 'Impressora não vinculada nesta unidade.');
    }
    await tx.directPrintConfig.upsert({ where:{unitId}, create:{unitId, mainStationId:stationId}, update:{mainStationId:stationId} });
    await tx.auditEvent.create({ data:{unitId, actorId, action:'PRINT_MAIN_CHANGED', entityType:'DirectPrintStation', entityId:stationId} });
  });
  return res.sendStatus(204);
}));

router.delete('/stations/:id', requireAuth, manager, handle(async (req, res) => {
  const stationId = clean(id, req.params.id);
  const { unitId, id:actorId } = req.user;
  await prisma.$transaction(async (tx) => {
    const changed = await tx.directPrintStation.updateMany({
      where:{id:stationId, unitId, enabled:true},
      data:{enabled:false, ready:false, tokenHash:null, pairingHash:null, pairingExpiresAt:null}
    });
    if (!changed.count) throw fail(404, 'Impressora não localizada.');
    await tx.directPrintConfig.updateMany({ where:{unitId, mainStationId:stationId}, data:{mainStationId:null} });
    await tx.directPrintJob.updateMany({ where:{stationId, status:'QUEUED'}, data:{status:'EXPIRED', payload:null} });
    await tx.auditEvent.create({ data:{unitId, actorId, action:'PRINT_STATION_REMOVED', entityType:'DirectPrintStation', entityId:stationId} });
  });
  return res.sendStatus(204);
}));

router.post('/jobs', printAuth, rateLimit({ limit:60, windowMs:60000, keyGenerator:(req) => req.user.id }), handle(async (req, res) => {
  const input = clean(z.object({
    browserId:id.optional(),
    requestKey:z.string().min(8).max(96).regex(/^[\w:-]+$/),
    targetId:id, image:z.string().min(44).max(320000).regex(/^[a-zA-Z0-9+/]+={0,2}$/)
  }).strict(), req.body);
  const { unitId, id:actorId } = req.user;
  if (req.printGrant && !['close:' + req.printGrant.shiftId, 'close-copy:' + req.printGrant.shiftId].includes(input.requestKey)) {
    throw fail(403, 'Autorização válida apenas para o fechamento deste caixa.');
  }
  if (!req.printGrant && /^(?:close|close-copy):/.test(input.requestKey)) throw fail(403, 'Autorização do fechamento não encontrada.');
  const jobKey = { unitId_requestKey:{ unitId, requestKey:input.requestKey } };
  const existing = await prisma.directPrintJob.findUnique({ where:jobKey, select:{id:true, actorId:true} });
  if (existing) {
    if (existing.actorId !== actorId) throw fail(409, 'Este comprovante já foi solicitado.');
    return res.status(202).json({ id:existing.id });
  }
  const { printer } = await routing(unitId, input.browserId);
  if (!printer || printer.id !== input.targetId) throw fail(409, 'Destino indisponível. Confira a impressora e reimprima o comprovante salvo.');
  const source = Buffer.from(input.image, 'base64');
  const safe = sharp(source, { limitInputPixels: 1800000, failOn:'error' });
  const meta = await safe.metadata().catch(() => null);
  if (meta?.format !== 'png' || meta.width !== (printer.paperWidth === 58 ? 432 : 544) || meta.height < 16 || meta.height > 3200) {
    throw fail(400, 'Formato de comprovante inválido.');
  }
  const payload = await safe.greyscale().png().toBuffer().catch(() => null);
  if (!payload || payload.length > 256000) throw fail(400, 'Comprovante não pôde ser preparado.');
  const job = await prisma.directPrintJob.upsert({
    where:jobKey, update:{},
    create:{unitId, stationId:printer.id, actorId, requestKey:input.requestKey, payload, expiresAt:new Date(Date.now() + QUEUE_MS)},
    select:{id:true, actorId:true}
  });
  if (job.actorId !== actorId) throw fail(409, 'Este comprovante já foi solicitado.');
  return res.status(202).json({id:job.id});
}));

router.get('/jobs/:id', printAuth, handle(async (req, res) => {
  const job = await prisma.directPrintJob.findFirst({
    where:{ id:clean(id, req.params.id), unitId:req.user.unitId, actorId:req.user.id, ...(req.printGrant ? { requestKey:{ in:['close:' + req.printGrant.shiftId, 'close-copy:' + req.printGrant.shiftId] } } : {}) },
    select:{status:true, claimedAt:true, expiresAt:true}
  });
  if (!job) throw fail(404, 'Trabalho não localizado.');
  return res.json({ status: printState(job) });
}));

if (process.env.STAFF_DIRECT_PRINT_ENABLED === 'true') {
  const timer = setInterval(async () => {
    const now=new Date();
    try {
      await prisma.directPrintJob.updateMany({ where:{status:'QUEUED', expiresAt:{lte:now}}, data:{status:'EXPIRED', payload:null} });
      await prisma.directPrintJob.deleteMany({ where:{createdAt:{lt:new Date(+now - 7 * 86400000)}} });
    } catch (error) {
      console.error('[direct-print cleanup]',error.code || error.name);
    }
  }, 60000);
  timer.unref();
}
export default router;
