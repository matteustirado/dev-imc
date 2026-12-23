import {SolidesError} from './solides.service.js';
const t=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max)||null:null;
const id=value=>/^[1-9]\d{0,17}$/.test(String(value??''))?String(value):null;
const norm=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const error=(code='INVALID_RECORDS')=>new SolidesError(502,code,'Não foi possível confirmar os dados oficiais.');
const iso=value=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value??''));if(!m)return null;const dt=new Date(value+'T00:00:00Z');return Number.isFinite(dt.getTime())&&dt.toISOString().slice(0,10)===value?value:null};
export function evaluationDates(query={},now=new Date()){
 if(Object.keys(query).some(key=>!['from','to'].includes(key)))throw new SolidesError(400,'INVALID_RANGE','Intervalo inválido.');
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const defaultFrom=new Date(Date.parse(local+'T00:00:00Z')-89*86400000).toISOString().slice(0,10);
 const from=iso(query.from??defaultFrom),to=iso(query.to??local);
 if(!from||!to||from>to||to>local||(Date.parse(to)-Date.parse(from))/86400000>366)throw new SolidesError(400,'INVALID_RANGE','Selecione um intervalo válido de até 366 dias.');
 const br=value=>value.split('-').reverse().join('/');
 return {from,to,params:{data_inicial:br(from),data_final:br(to)}};
}
export function projectPeopleRecords(kind,raw,employees){
 if(!Array.isArray(raw)||raw.length>10000)throw error();
 const byId=new Map(employees.map(item=>[item.externalId,item]));
 const rows=[];
 for(const r of raw){
  if(!r||typeof r!=='object')throw error();
  const employeeId=kind==='incidents'||kind==='feedback'?id(r.colaborador?.id):kind==='reviews'?id(r.ratedId):id(r.id);
  if(!employeeId||!byId.has(employeeId))continue;
  const employee=byId.get(employeeId);
  if(kind==='incidents'||kind==='feedback'){
   const type=t(r.typeIncident),externalId=id(r.id);
   if(!externalId||!type)throw error();
   if(kind==='feedback'&&norm(type)!=='feedback')continue;
   if(kind==='incidents'&&norm(type)==='feedback')continue;
   rows.push({externalId,employeeId,name:employee.name,type,date:t(r.incidentDate,30),classification:t(r.classification,40),comment:t(r.comment,2000)});
  }else if(kind==='reviews'){
   const externalId=id(r.evaluationId);
   if(!externalId)throw error();
   const evaluator=byId.get(id(r.evaluatorId));
   const criteria=Array.isArray(r.criterions)?r.criterions.slice(0,60).flatMap(c=>c&&typeof c==='object'?Object.entries(c).filter(([k,v])=>typeof v==='number'&&/^[\p{L} _-]{1,60}$/u.test(k)&&Number.isFinite(v)).map(([label,grade])=>({label,grade})):[]):[];
   rows.push({externalId,employeeId,name:employee.name,evaluator:evaluator?.name||null,position:employee.position,department:employee.department,criteria,comment:t(r.comments,2000)});
  }else if(kind==='profiler'){
   rows.push({externalId:employeeId,employeeId,name:employee.name,position:employee.position,profile:t(r.perfil,40),date:t(r.testDate,30)});
  }
 }
 return rows;
}