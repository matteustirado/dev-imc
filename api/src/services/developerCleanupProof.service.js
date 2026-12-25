import crypto from 'node:crypto';

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const str = value => value == null ? null : String(value);
const ordered = (rows, transform) => [...(rows || [])].sort((a,b)=>a.id.localeCompare(b.id)).map(transform);
export const validBackup = value => typeof value === 'string' && /^[A-Za-z0-9_.:-]{8,80}$/.test(value);
export function cleanupDigest(kind, record, linkedCouponsCount=0){
 const counts=Object.entries(record._count||{}).sort(([a],[b])=>a.localeCompare(b));
 if(kind==='shift')return hash([record.id,record.status,str(record.initialBalance),record.posTerminal,counts]);
 return hash([record.id,record.status,record.shift?.id,record.shift?.status,record.lockerId,record.wristbandId,record.couponId,str(record.entryPrice),counts,linkedCouponsCount,
 ordered(record.orders,o=>[o.id,o.status,str(o.totalAmount),ordered(o.items,i=>[i.id,str(i.quantity),ordered(i.stockMovementRecords,m=>[m.id,m.inventoryItemId,m.inventoryLotId,m.kind,str(m.quantity)])])])]);
}
export function createCleanupProofs({now=Date.now,ttl=120_000,capacity=128}={}){
 const entries=new Map();
 const scope=(actor,kind,id)=>[actor.id,actor.unitId,kind,id].join(':');
 function issue(actor,kind,id,digest){
  for(const [key,v] of entries)if(v.expires<=now())entries.delete(key);
  while(entries.size>=capacity)entries.delete(entries.keys().next().value);
  const token=crypto.randomBytes(32).toString('base64url');
  entries.set(token,{scope:scope(actor,kind,id),digest,expires:now()+ttl});
  return token;
 }
 function consume(actor,kind,id,token,digest){
  const p=entries.get(token);
  if(!p||p.expires<=now()||p.scope!==scope(actor,kind,id)||p.digest!==digest)return false;
  entries.delete(token);
  return true;
 }
 return {issue,consume};
}
export const cleanupProofs=createCleanupProofs();
export function cleanupProofError(){return {status:409,message:'Prévia inválida, expirada ou alterada. Inspecione novamente.'}}
