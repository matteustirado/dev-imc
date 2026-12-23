import { createHash, timingSafeEqual } from 'node:crypto';
import { SolidesError, getSolidesStatus, parseSolidesPagination } from './solides.service.js';
import { getGestaoProviderBinding } from './solidesLink.service.js';

const LIMIT = 100;
const MAX_PAGES = 100;
const admin = actor => actor?.unitId && ['ADMIN', 'DEVELOPER'].includes(actor.role) && actor.effectiveRole !== 'SYSTEM';
const denied = () => new SolidesError(403, 'SYNC_DENIED', 'Permissão negada.');
const disabled = () => new SolidesError(503, 'SYNC_DISABLED', 'Sincronização Gestão não habilitada.');
const invalid = () => new SolidesError(502, 'INCOMPLETE_SNAPSHOT', 'Consulta incompleta; diretório anterior preservado.');
const safeExternalId = value => typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value);
const select = { externalId:true, name:true, position:true, department:true, manager:true, active:true, present:true, updatedAt:true };

export function getDirectoryBinding(actor, env = process.env) {
  return env.SOLIDES_GESTAO_SYNC_ENABLED === 'true' ? getGestaoProviderBinding(actor,env) : null;
}

export async function loadGestaoDirectoryDisplays({ prisma, actor, userIds, env = process.env }) {
  const result = new Map();
  const binding = getDirectoryBinding(actor, env);
  if (!binding || env.SOLIDES_GESTAO_LINKS_ENABLED !== 'true' || actor.effectiveRole === 'SYSTEM' || !Array.isArray(userIds)) return result;
  const ids = [...new Set(userIds.filter(id => typeof id === 'string' && id.length <= 191))].slice(0, 1000);
  if (!ids.length) return result;
  try {
    const links = await prisma.solidesGestaoLink.findMany({
      where: { unitId: actor.unitId, providerBinding: binding, userId: { in: ids },
        user: { unitId: actor.unitId, isActive: true, role: { not: 'DEVELOPER' } } },
      select: { userId:true, gestaoExternalId:true }
    });
    if (!links.length) return result;
    const rows = await prisma.solidesGestaoDirectory.findMany({
      where: { unitId: actor.unitId, providerBinding: binding, active:true, present:true,
        externalId: { in: links.map(link => link.gestaoExternalId) } },
      select
    });
    const byExternal = new Map(rows.map(row => [row.externalId,row]));
    for (const link of links) {
      const row = byExternal.get(link.gestaoExternalId);
      if (row) result.set(link.userId, { name:row.name, position:row.position, sector:row.department, syncedAt:row.updatedAt });
    }
    return result;
  } catch { return result; }
}

const clean = value => value === null || value === undefined ? null :
  typeof value === 'string' && value.length <= 160 ? value.trim() || null : (() => { throw invalid(); })();

async function collect(reader, actor) {
  const records = new Map();
  if (typeof reader.snapshotPage !== 'function') throw invalid();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await reader.snapshotPage(actor, { page: String(page), pageSize: String(LIMIT) });
    if (!response || response.page !== page || response.pageSize !== LIMIT ||
      !Array.isArray(response.items) || response.items.length > LIMIT ||
      !Number.isInteger(response.rawLength) || response.rawLength < response.items.length ||
      response.rawLength > LIMIT || response.hasMore !== (response.rawLength === LIMIT)) throw invalid();
    for (const row of response.items) {
      if (!row || !safeExternalId(row.externalId) || records.has(row.externalId) || typeof row.active !== 'boolean') throw invalid();
      const name = clean(row.name);
      if (!name) throw invalid();
      records.set(row.externalId, { externalId:row.externalId, name, active:row.active,
        position:clean(row.position), department:clean(row.department), manager:clean(row.manager) });
    }
    if (!response.hasMore) return [...records.values()].sort((a,b) => a.externalId.localeCompare(b.externalId));
  }
  throw invalid();
}

const fingerprint = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const EVENTS = new Set(['novo_colaborador','edicao_colaborador','demissao_colaborador']);
const validWebhookSecret = secret => typeof secret === 'string' && /^[\x21-\x7e]{32,256}$/.test(secret);

export function authorizeGestaoWebhook(headers, body, env = process.env) {
  const secret = env.SOLIDES_GESTAO_WEBHOOK_SECRET;
  const supplied = headers?.['x-vortice-solides-webhook'];
  if (env.SOLIDES_GESTAO_WEBHOOK_ENABLED !== 'true' || !validWebhookSecret(secret) || typeof supplied !== 'string' || supplied.length > 256 ||
    !timingSafeEqual(createHash('sha256').update(secret).digest(),createHash('sha256').update(supplied).digest())) throw denied();
  if (!body || !EVENTS.has(body.acao)) throw new SolidesError(400,'UNSUPPORTED_EVENT','Evento não suportado.');
}

export function createSolidesSyncService({ prisma, reader, env = process.env, now = () => new Date(), schedule = setTimeout, repeat = setInterval }) {
  let running = null, queued = false, wake = null, lastStarted = 0;
  const machineActor = () => ({unitId:env.SOLIDES_UNIT_ID?.trim(),role:'ADMIN',effectiveRole:'ADMIN'});
  const stateFor = async (actor,binding) => prisma.solidesGestaoSyncState.findFirst({where:{unitId:actor.unitId,providerBinding:binding}});
  const reconcile = async actor => {
    const binding = getDirectoryBinding(actor,env);
    if (!binding) throw disabled();
    const attemptedAt = now();
    const unit = await prisma.unit.findFirst({where:{id:actor.unitId,isActive:true},select:{id:true}});
    if (!unit) throw disabled();
    try {
      const rows = await collect(reader,actor);
      const repeat = await collect(reader,actor);
      if (fingerprint(rows) !== fingerprint(repeat) || getDirectoryBinding(actor,env) !== binding) throw invalid();
      return await prisma.$transaction(async tx => {
        const previous = await tx.solidesGestaoSyncState.findUnique({where:{unitId:actor.unitId}});
        if (previous?.lastAttemptAt > attemptedAt) throw invalid();
        if (!rows.length && previous?.count > 0) throw invalid();
        const stamp = now();
        for (const row of rows) {
          const data = {...row,providerBinding:binding,present:true,updatedAt:stamp};
          await tx.solidesGestaoDirectory.upsert({where:{unitId_externalId:{unitId:actor.unitId,externalId:row.externalId}},
            create:{...data,unitId:actor.unitId},update:data});
        }
        await tx.solidesGestaoDirectory.updateMany({where:{unitId:actor.unitId,providerBinding:binding,present:true,
          externalId:{notIn:rows.map(row=>row.externalId)}},data:{present:false,updatedAt:stamp}});
        await tx.solidesGestaoSyncState.upsert({where:{unitId:actor.unitId},
          create:{unitId:actor.unitId,providerBinding:binding,lastSyncedAt:stamp,lastAttemptAt:attemptedAt,count:rows.length,lastError:null},
          update:{providerBinding:binding,lastSyncedAt:stamp,lastAttemptAt:attemptedAt,count:rows.length,lastError:null}});
        await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id||null,action:'SOLIDES_GESTAO_SYNC_COMPLETED',entityType:'SolidesGestaoSyncState',entityId:actor.unitId,details:{count:rows.length}}});
        return {synced:true,count:rows.length,lastSyncedAt:stamp};
      },{isolationLevel:'Serializable',timeout:60000});
    } catch (error) {
      const code = error instanceof SolidesError ? error.code : 'SYNC_FAILED';
      try {
        await prisma.$transaction(async tx => {
          const previous = await tx.solidesGestaoSyncState.findUnique({where:{unitId:actor.unitId}});
          if (previous?.lastAttemptAt > attemptedAt || (previous && previous.providerBinding !== binding)) return;
          await tx.solidesGestaoSyncState.upsert({where:{unitId:actor.unitId},
            create:{unitId:actor.unitId,providerBinding:binding,lastAttemptAt:attemptedAt,lastError:code},
            update:{lastAttemptAt:attemptedAt,lastError:code}});
          await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id||null,action:'SOLIDES_GESTAO_SYNC_FAILED',entityType:'SolidesGestaoSyncState',entityId:actor.unitId,details:{}}});
        },{isolationLevel:'Serializable'});
      } catch {}
      throw error instanceof SolidesError ? error : invalid();
    }
  };
  const start = actor => {
    if (running) return running;
    lastStarted = Date.now();
    running = reconcile(actor).finally(() => { running = null; if (queued) queue(); });
    return running;
  };
  function queue() {
    queued = true;
    if (wake || running) return;
    wake = schedule(() => {
      wake = null;
      queued = false;
      start(machineActor()).catch(() => {});
    }, Math.max(2000, 60000 - (Date.now()-lastStarted)));
    wake?.unref?.();
  }
  return {
    async status(actor) {
      if (!admin(actor)) throw denied();
      const binding = getDirectoryBinding(actor,env);
      const configured = getSolidesStatus(actor,env).gestao.configured;
      const state = binding ? await stateFor(actor,binding) : null;
      return {configured,enabled:Boolean(binding),webhookEnabled:Boolean(binding && env.SOLIDES_GESTAO_WEBHOOK_ENABLED === 'true' && validWebhookSecret(env.SOLIDES_GESTAO_WEBHOOK_SECRET)),
        lastSyncedAt:state?.lastSyncedAt || null,lastAttemptAt:state?.lastAttemptAt || null,
        count:state?.count || 0,lastError:state?.lastError || null,syncing:Boolean(binding && running)};
    },
    async audit(actor,query) {
      if (!admin(actor) || actor.unitId !== env.SOLIDES_UNIT_ID?.trim()) throw denied();
      const {page,pageSize}=parseSolidesPagination(query);
      const actions=['SOLIDES_GESTAO_SYNC_COMPLETED','SOLIDES_GESTAO_SYNC_FAILED','SOLIDES_GESTAO_LINK_APPROVED','SOLIDES_GESTAO_LINK_REVOKED','SOLIDES_CATALOG_REQUESTED','SOLIDES_CATALOG_VERIFIED','SOLIDES_CATALOG_REVIEW_REQUIRED','SOLIDES_GESTAO_PROFILE_WRITE_ATTEMPT','SOLIDES_GESTAO_PROFILE_WRITE_REJECTED','SOLIDES_GESTAO_PROFILE_WRITE_VERIFIED','SOLIDES_GESTAO_PROFILE_WRITE_REQUIRES_REVIEW'];
      const rows=await prisma.auditEvent.findMany({where:{unitId:actor.unitId,action:{in:actions}},orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*pageSize,take:pageSize+1,select:{id:true,action:true,createdAt:true}});
      return {items:rows.slice(0,pageSize),page,pageSize,hasMore:rows.length>pageSize};
    },
    async directory(actor,query) {
      if (!admin(actor)) throw denied();
      const {page,pageSize} = parseSolidesPagination(query);
      const binding=getDirectoryBinding(actor,env);
      if (!binding) throw disabled();
      const [records,state]=await Promise.all([prisma.solidesGestaoDirectory.findMany({
        where:{unitId:actor.unitId,providerBinding:binding},orderBy:[{name:'asc'},{externalId:'asc'}],
        skip:(page-1)*pageSize,take:pageSize+1,select
      }),stateFor(actor,binding)]);
      return {items:records.slice(0,pageSize),page,pageSize,hasMore:records.length>pageSize,lastSyncedAt:state?.lastSyncedAt||null};
    },
    async manual(actor) {
      if (!admin(actor)) throw denied();
      if (!getDirectoryBinding(actor,env)) throw disabled();
      if (!running && Date.now()-lastStarted < 60000) throw new SolidesError(429,'SYNC_COOLDOWN','Aguarde um minuto.');
      return start(actor);
    },
    webhook(headers,body) {
      authorizeGestaoWebhook(headers,body,env);
      if (!getDirectoryBinding(machineActor(),env)) throw disabled();
      queue();
      return {accepted:true};
    },
    startPolling() {
      if (env.SOLIDES_GESTAO_POLL_ENABLED !== 'true' || !getDirectoryBinding(machineActor(),env)) return;
      queue();
      const timer=repeat(queue,12*60*60*1000);
      timer.unref();
    }
  };
}