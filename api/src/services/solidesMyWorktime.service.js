import { SolidesError } from './solides.service.js';
import { getSolidesDpBinding } from './solidesDpLinks.service.js';

const storedRoles=['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','ADMIN'];
const roles=new Set([...storedRoles,'PROCUREMENT','DJ']);
const kinds=new Set(['history','balance','adjustments']);
const invalid=()=>new SolidesError(400,'INVALID_WORKTIME_PERIOD','Selecione um período válido, de até 31 dias, dentro do limite de consulta.');
const denied=()=>new SolidesError(403,'DP_WORKTIME_DENIED','Acesso negado.');
const unlinked=()=>new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
const formatDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});

function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'2020-01-01')return false;
 const parsed=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(parsed)&&new Date(parsed).toISOString().slice(0,10)===value;
}

export function parseWorktimePeriod(query,now=new Date(),allowFuture=false){
 if(!query||Object.keys(query).length!==2||Object.keys(query).some(k=>!['from','to'].includes(k)))throw invalid();
 const {from,to}=query;
 const today=formatDate.format(now);
 const maximum=allowFuture?formatDate.format(new Date(now.getTime()+365*86400000)):today;
 if(!validDate(from)||!validDate(to)||from>to||to>maximum)throw invalid();
 const startMs=Date.parse(from+'T00:00:00-03:00');
 const endMs=Date.parse(to+'T23:59:59.999-03:00');
 if(endMs-startMs>=31*86400000)throw invalid();
 return {from,to,startMs,endMs};
}

export function createSolidesMyWorktime({prisma,reader,env=process.env,now=()=>new Date()}){
 function managedWhere(actor){
  if(!actor?.id||!actor.unitId||!['ADMIN','DEVELOPER'].includes(actor.role)||actor.effectiveRole!==actor.role)throw denied();
  const providerBinding=getSolidesDpBinding(actor,env);
  if(!providerBinding)throw unlinked();
  return {unitId:actor.unitId,providerBinding,user:{unitId:actor.unitId,isActive:true,role:{in:storedRoles}}};
 }
 return {
  async managedTargets(actor){
   const where=managedWhere(actor);
   const rows=await prisma.solidesDpLink.findMany({where,select:{id:true,user:{select:{name:true}}},take:501,orderBy:{id:'asc'}});
   if(rows.length>500)throw new SolidesError(503,'DP_LINK_LIMIT','Lista de vínculos precisa ser revisada.');
   return rows.map(row=>({id:row.id,name:row.user.name}));
  },
  async readManaged(actor,linkId,query,kind='adjustments'){
   const where=managedWhere(actor);
   if(typeof linkId!=='string'||!/^[a-zA-Z0-9_-]{1,191}$/.test(linkId))throw unlinked();
   if(!kinds.has(kind))throw invalid();
   const period=parseWorktimePeriod(query,now(),kind==='adjustments');
   const select={id:true,dpExternalId:true,companyExternalId:true,providerBinding:true};
   const link=await prisma.solidesDpLink.findFirst({where:{...where,id:linkId},select});
   if(!link)throw unlinked();
   const result=kind==='adjustments'?await reader.managedDpAdjustments(actor,link.dpExternalId,link.companyExternalId,period):await reader.managedDpWorktime(actor,kind,link.dpExternalId,link.companyExternalId,period);
   const confirmed=await prisma.solidesDpLink.findFirst({where:{...where,id:linkId,dpExternalId:link.dpExternalId,companyExternalId:link.companyExternalId},select});
   if(!confirmed||confirmed.id!==link.id||confirmed.dpExternalId!==link.dpExternalId||confirmed.companyExternalId!==link.companyExternalId||confirmed.providerBinding!==where.providerBinding)throw unlinked();
   return {...result,from:period.from,to:period.to,checkedAt:now().toISOString()};
  },
  async read(actor,kind,query){
   if(!actor?.id||!actor.unitId||!storedRoles.includes(actor.role)||!roles.has(actor.effectiveRole))throw denied();
   if(!kinds.has(kind))throw invalid();
   const period=parseWorktimePeriod(query,now(),kind==='adjustments');
   const providerBinding=getSolidesDpBinding(actor,env);
   if(!providerBinding)throw unlinked();
   const where={unitId:actor.unitId,userId:actor.id,providerBinding,user:{unitId:actor.unitId,isActive:true,role:{in:storedRoles}}};
   const select={id:true,dpExternalId:true,companyExternalId:true,providerBinding:true};
   const link=await prisma.solidesDpLink.findFirst({where,select});
   if(!link)throw unlinked();
   const result=await reader.myWorktime(actor,kind,link.dpExternalId,link.companyExternalId,period);
   const confirmed=await prisma.solidesDpLink.findFirst({where:{...where,id:link.id,dpExternalId:link.dpExternalId,companyExternalId:link.companyExternalId},select});
   if(!confirmed||confirmed.id!==link.id||confirmed.dpExternalId!==link.dpExternalId||confirmed.companyExternalId!==link.companyExternalId||confirmed.providerBinding!==providerBinding)throw unlinked();
   return {...result,from:period.from,to:period.to,checkedAt:now().toISOString()};
  }
 };
}
