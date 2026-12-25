import crypto from 'node:crypto';
const TTL=120_000;
const CAP=100;
function repairError(code,message){return Object.assign(new Error(message),{code})}
const orphanWhere=unitId=>({unitId,status:'IN_USE',checkIns:{none:{status:'OPEN'}}});
async function candidates(db,unitId){
 const [lockers,wristbands]=await Promise.all([db.locker.findMany({where:orphanWhere(unitId),select:{id:true,number:true},orderBy:{id:'asc'},take:CAP+1}),db.wristband.findMany({where:orphanWhere(unitId),select:{id:true,number:true},orderBy:{id:'asc'},take:CAP+1})]);
 return {lockers,wristbands,total:lockers.length+wristbands.length};
}
const digest=({lockers,wristbands})=>crypto.createHash('sha256').update(JSON.stringify([lockers.map(r=>r.id),wristbands.map(r=>r.id)])).digest('hex');
export function createDeveloperRepair({db,now=Date.now,ttlMs=TTL,maxPreviews=128}){
 const previews=new Map();
 function prune(){const t=now();for(const [key,p] of previews)if(p.expiresAt<=t)previews.delete(key);while(previews.size>=maxPreviews)previews.delete(previews.keys().next().value)}
 async function preview({unitId,userId}){
  const list=await candidates(db,unitId);const allowed=list.total>0&&list.total<=CAP;let previewId=null,expiresAt=null;
  if(allowed){prune();previewId=crypto.randomBytes(32).toString('base64url');expiresAt=now()+ttlMs;previews.set(previewId,{unitId,userId,expiresAt,digest:digest(list),total:list.total})}
  return {previewId,expiresAt,total:list.total,capped:list.total>CAP,lockers:list.lockers.slice(0,CAP).map(x=>x.number),wristbands:list.wristbands.slice(0,CAP).map(x=>x.number)};
 }
 async function repair({unitId,userId,previewId,confirmed,backupReference,reason}){
  const p=previews.get(previewId);
  if(!p||p.unitId!==unitId||p.userId!==userId||p.expiresAt<=now())throw repairError('PREVIEW_INVALID','Prévia inválida, expirada ou de outra sessão autorizada.');
  if(confirmed!==true||typeof backupReference!=='string'||!/^[A-Za-z0-9_.:-]{8,80}$/.test(backupReference)||typeof reason!=='string'||reason.trim().length<8||reason.length>200)throw repairError('CONFIRM_REQUIRED','Confirme o backup externo e informe justificativa.');
  previews.delete(previewId);
  return db.$transaction(async tx=>{
   const current=await candidates(tx,unitId);
   if(current.total!==p.total||current.total>CAP||digest(current)!==p.digest)throw repairError('STALE_PREVIEW','Os registros mudaram. Gere nova prévia.');
   const fix=async(model,rows)=>rows.length?(await model.updateMany({where:{...orphanWhere(unitId),id:{in:rows.map(r=>r.id)}},data:{status:'AVAILABLE'}})).count:0;
   const lockers=await fix(tx.locker,current.lockers),wristbands=await fix(tx.wristband,current.wristbands);
   if(lockers!==current.lockers.length||wristbands!==current.wristbands.length)throw repairError('STALE_PREVIEW','A operação mudou. Nenhuma alteração será mantida.');
   await tx.auditEvent.create({data:{unitId,actorId:userId,action:'DEV_FIX_ORPHAN_RESOURCES',entityType:'Unit',entityId:unitId,details:{releasedLockers:lockers,releasedWristbands:wristbands,scopeDigest:p.digest,backupReference,reason:reason.trim(),backupVerification:'DECLARADO_PELO_DEV'}}});
   return {releasedLockers:lockers,releasedWristbands:wristbands};
  },{isolationLevel:'Serializable'});
 }
 return {preview,repair};
}
