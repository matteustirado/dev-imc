import {createHash} from 'node:crypto';
import {SolidesError} from './solides.service.js';
import {parseWorktimePeriod} from './solidesMyWorktime.service.js';
const pageSize=4;
const snapshotFor=targets=>createHash('sha256').update(JSON.stringify(targets.map(t=>[t.id,t.name]))).digest('hex');
const invalid=()=>new SolidesError(400,'INVALID_JOURNEY_REPORT','Selecione um período e página válidos.');
const conflict=()=>new SolidesError(409,'JOURNEY_REPORT_CHANGED','A lista de vínculos mudou; consulte o período novamente.');
const numberOrNull=n=>Number.isSafeInteger(n)?n:null;
export function createSolidesJourneyReport({worktime,schedule,now=()=>new Date()}){
 return {async read(actor,query){
  if(!actor?.id||!actor.unitId||!['ADMIN','DEVELOPER'].includes(actor.role)||actor.effectiveRole!==actor.role)throw new SolidesError(403,'DP_REPORT_DENIED','Acesso negado.');
  if(!query||Object.keys(query).some(k=>!['from','to','page','snapshot'].includes(k))||typeof query.page!=='string'||!/^\d{1,3}$/.test(query.page)||Number(query.page)<1)throw invalid();
  const {from,to}=parseWorktimePeriod({from:query.from,to:query.to},now());
  const page=Number(query.page),targets=await worktime.managedTargets(actor),snapshot=snapshotFor(targets);
  if(page>1&&query.snapshot!==snapshot)throw conflict();
  if(page===1&&query.snapshot!==undefined&&query.snapshot!==snapshot)throw conflict();
  if(page>Math.max(1,Math.ceil(targets.length/pageSize)))throw invalid();
  const batch=targets.slice((page-1)*pageSize,page*pageSize),rows=[];
  // At most two employee reads are in flight. No missing values are converted to zero.
  for(let i=0;i<batch.length;i+=2){
   rows.push(...await Promise.all(batch.slice(i,i+2).map(async target=>{
    const [b,s]=await Promise.allSettled([worktime.readManaged(actor,target.id,{from,to},'balance'),schedule.readManaged(actor,target.id,{})]);
    const balance=b.status==='fulfilled'?b.value.balance:null;
    const weekly=s.status==='fulfilled'?s.value:null;
    return {id:target.id,name:target.name,balanceStatus:b.status==='rejected'?'unavailable':balance?'available':'empty',scheduleStatus:s.status==='rejected'?'unavailable':weekly?.kind||'unavailable',currentSchedule:weekly?.kind==='weekly'?weekly.name??null:null,plannedMinutes:numberOrNull(balance?.plannedMinutes),workedMinutes:numberOrNull(balance?.workedMinutes),periodMinutes:numberOrNull(balance?.periodMinutes),totalMinutes:numberOrNull(balance?.totalMinutes),workedDays:numberOrNull(balance?.workedDays)};
   })));
  }
  if(snapshotFor(await worktime.managedTargets(actor))!==snapshot)throw conflict();
  return {from,to,page,snapshot,total:targets.length,nextPage:page*pageSize<targets.length?page+1:null,rows,checkedAt:now().toISOString()};
 }};
}