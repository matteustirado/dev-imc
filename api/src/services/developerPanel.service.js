import { resolveEffectiveRole } from '../utils/rbac.js';

export function isHumanDeveloper(user){
 return !!user?.id && !!user?.unitId && user.role==='DEVELOPER'&&resolveEffectiveRole(user.role,user.position)==='DEVELOPER'&&user.effectiveRole!=='SYSTEM'&&user.isActive!==false;
}
export function requireHumanDeveloper(req,res,next){
 if(!isHumanDeveloper(req.user))return res.status(403).json({error:'Acesso restrito ao desenvolvedor autenticado.'});
 return next();
}

const iso=value=>value instanceof Date&&!Number.isNaN(value.getTime())?value.toISOString():null;
const safeType=(value,pattern)=>typeof value==='string'&&pattern.test(value)?value:'OCULTO';
const actionPattern=/^[A-Z][A-Z_]{0,63}$/;
const typePattern=/^[A-Za-z][A-Za-z_]{0,63}$/;
const ROLES=new Set(['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','PROCUREMENT','DJ','ADMIN','DEVELOPER','SYSTEM']);
const states=new Set(['QUEUED','CLAIMED','SPOOLED','EXPIRED','REJECTED','UNKNOWN']);
const recent=(value,at,threshold)=>value instanceof Date&&at-value.getTime()>=0&&at-value.getTime()<threshold;
const safeMetric=async fn=>{try{return await fn()}catch{return undefined}};

// Each query is explicitly scoped and uses a restricted projection. Failures remain unknown.
export async function collectDeveloperPanel({prisma,rawIo,telemetry,unitId,now=Date.now}){
 const at=now();
 const dbResult=await safeMetric(async()=>{const start=performance.now();await prisma.$queryRaw`SELECT 1`;return Math.max(1,Math.round(performance.now()-start))});
 const [openCheckInsCount,lockersInUse,lockersAvailable,wristbandsInUse,pendingBarItems,pendingTicketsCount,orphanLockers,orphanWristbands,staleBarItems,audit,stations,jobs,display,settings,gestao,dpLinks,rhLinks,site]=await Promise.all([
 safeMetric(()=>prisma.checkIn.count({where:{status:'OPEN',shift:{unitId}}})),
 safeMetric(()=>prisma.locker.count({where:{unitId,status:'IN_USE'}})),
 safeMetric(()=>prisma.locker.count({where:{unitId,status:'AVAILABLE'}})),
 safeMetric(()=>prisma.wristband.count({where:{unitId,status:'IN_USE'}})),
 safeMetric(()=>prisma.orderItem.count({where:{voidedAt:null,fulfillmentStatus:'PENDING',order:{shift:{unitId},status:{not:'CANCELLED'}}}})),
 safeMetric(()=>prisma.supportTicket.count({where:{unitId,status:'PENDING'}})),
 safeMetric(()=>prisma.locker.count({where:{unitId,status:'IN_USE',checkIns:{none:{status:'OPEN'}}}})),
 safeMetric(()=>prisma.wristband.count({where:{unitId,status:'IN_USE',checkIns:{none:{status:'OPEN'}}}})),
 safeMetric(()=>prisma.orderItem.count({where:{voidedAt:null,fulfillmentStatus:'PENDING',order:{shift:{unitId},checkIn:{status:{not:'OPEN'}}}}})),
 safeMetric(()=>prisma.auditEvent.findMany({where:{unitId},select:{action:true,entityType:true,createdAt:true},orderBy:{createdAt:'desc'},take:40})),
 safeMetric(()=>prisma.directPrintStation.findMany({where:{unitId},select:{paperWidth:true,enabled:true,ready:true,lastSeenAt:true},orderBy:{lastSeenAt:'desc'},take:50})),
 safeMetric(()=>prisma.directPrintJob.groupBy({by:['status'],where:{unitId,createdAt:{gte:new Date(at-24*60*60*1000)}},_count:{_all:true}})),
 safeMetric(()=>prisma.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true,lastDisplayHeartbeatAt:true}})),
 safeMetric(()=>prisma.unitSettings.findUnique({where:{unitId},select:{nfcEnabled:true}})),
 safeMetric(()=>prisma.solidesGestaoSyncState.findUnique({where:{unitId},select:{lastSyncedAt:true,lastAttemptAt:true,count:true,lastError:true}})),
 safeMetric(()=>prisma.solidesDpLink.count({where:{unitId}})),
 safeMetric(()=>prisma.solidesGestaoLink.count({where:{unitId}})),
 safeMetric(()=>prisma.siteConfig.findUnique({where:{unitId},select:{updatedAt:true}}))
 ]);
 const mem=process.memoryUsage();let socketCount,terminals;
 if(rawIo?.sockets?.sockets){const counts=new Map();socketCount=0;for(const socket of rawIo.sockets.sockets.values()){if(socket.user?.unitId!==unitId)continue;socketCount++;const role=resolveEffectiveRole(socket.user.role,socket.user.position);const key=ROLES.has(role)?role:'OUTRO';counts.set(key,(counts.get(key)||0)+1)}terminals=[...counts].map(([role,count])=>({role,count}))}
 return {
 timestamp:new Date(at).toISOString(),
 runtime:{nodeVersion:process.version,environment:process.env.NODE_ENV==='production'?'production':'development',uptimeSeconds:Math.floor(process.uptime()),databaseOk:dbResult!==undefined,dbLatencyMs:dbResult,memory:{rssMb:Math.round(mem.rss/1048576),heapUsedMb:Math.round(mem.heapUsed/1048576),heapTotalMb:Math.round(mem.heapTotal/1048576)}},
 counters:{openCheckInsCount,lockersInUse,lockersAvailable,wristbandsInUse,pendingBarItems,pendingTicketsCount},
 integrity:{orphanLockers,orphanWristbands,staleBarItems},
 auditLogs:audit?.map(a=>({action:safeType(a.action,actionPattern),entityType:safeType(a.entityType,typePattern),createdAt:iso(a.createdAt)})),auditAvailable:Array.isArray(audit),
 devices:{socketCount,terminals,nfcEnabled:settings?.nfcEnabled,
 printStations:stations?.map(s=>({paperWidth:s.paperWidth,enabled:s.enabled,lastSeenAt:iso(s.lastSeenAt),online:!!s.enabled&&recent(s.lastSeenAt,at,60_000),ready:!!s.ready&&recent(s.lastSeenAt,at,60_000)})),
 printJobs:jobs?Object.fromEntries(jobs.filter(j=>states.has(j.status)).map(j=>[j.status,j._count._all])):undefined,
 display:display?{lastDisplayHeartbeatAt:iso(display.lastDisplayHeartbeatAt),isPlaying:display.isPlaying,online:recent(display.lastDisplayHeartbeatAt,at,30_000)}:undefined},
 integrations:{dpLinks,rhLinks,siteUpdatedAt:iso(site?.updatedAt),gestao:gestao?{lastSyncedAt:iso(gestao.lastSyncedAt),lastAttemptAt:iso(gestao.lastAttemptAt),count:gestao.count,failed:!!gestao.lastError}:undefined},
 telemetry:telemetry?.snapshot(unitId)
 };
}

// Limited cache by unit avoids repeated fan-out during concurrent refreshes.
export function createDeveloperSnapshotLoader({collect=collectDeveloperPanel,ttlMs=10000,maxEntries=64,now=Date.now}={}){
 const cached=new Map();
 return async options=>{
  const key=options.unitId,time=now(),previous=cached.get(key);
  if(previous&&time-previous.at<ttlMs)return previous.value;
  if(cached.size>=maxEntries&&!cached.has(key))cached.delete(cached.keys().next().value);
  const value=Promise.resolve().then(()=>collect(options));cached.set(key,{at:time,value});
  try{return await value}catch(error){if(cached.get(key)?.value===value)cached.delete(key);throw error}
 };
}
