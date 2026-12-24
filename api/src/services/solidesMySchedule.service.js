import {SolidesError} from './solides.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';

const storedRoles=['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','ADMIN'];
const roles=new Set([...storedRoles,'PROCUREMENT','DJ']);
const denied=()=>new SolidesError(403,'DP_SCHEDULE_DENIED','Acesso negado.');
const unlinked=()=>new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');

export function createSolidesMySchedule({prisma,reader,env=process.env}){
 async function readScoped(actor,query,managedLinkId=null,changes=false){
   const managed=managedLinkId!==null;
   if(!actor?.id||!actor.unitId||!(managed?['ADMIN','DEVELOPER'].includes(actor.role)&&actor.effectiveRole===actor.role:storedRoles.includes(actor.role)&&roles.has(actor.effectiveRole)))throw denied();
   if(managed&&(typeof managedLinkId!=='string'||!/^[a-zA-Z0-9_-]{1,191}$/.test(managedLinkId)))throw unlinked();
   let monthQuery=null;
   if(changes){
    const current=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit'}).format(new Date());
    const [cy,cm]=current.split('-').map(Number);
    const year=Number(query.year),month=Number(query.month);
    if(Object.keys(query).sort().join(',')!=='month,year'||typeof query.year!=='string'||!/^20\d{2}$/.test(query.year)||typeof query.month!=='string'||! /^(?:[1-9]|1[0-2])$/.test(query.month)||Math.abs((year-cy)*12+month-cm)>12)throw new SolidesError(400,'INVALID_QUERY','Selecione um mês válido.');
    monthQuery={year,month};
   }else if(Object.keys(query).length)throw new SolidesError(400,'INVALID_QUERY','Não são aceitos filtros de colaborador.');
   const providerBinding=getSolidesDpBinding(actor,env);
   if(!providerBinding)throw unlinked();
   const where={unitId:actor.unitId,...(managed?{id:managedLinkId}:{userId:actor.id}),providerBinding,user:{unitId:actor.unitId,isActive:true,role:{in:storedRoles}}};
   const select={id:true,dpExternalId:true,companyExternalId:true,providerBinding:true};
   const link=await prisma.solidesDpLink.findFirst({where,select});
   if(!link)throw unlinked();
   const result=changes?await reader.myScheduleChanges(actor,link.dpExternalId,link.companyExternalId,monthQuery):await reader.myWeeklySchedule(actor,link.dpExternalId,link.companyExternalId,managed);
   const confirmed=await prisma.solidesDpLink.findFirst({where:{...where,id:link.id,dpExternalId:link.dpExternalId,companyExternalId:link.companyExternalId},select});
   if(!confirmed||confirmed.id!==link.id||confirmed.dpExternalId!==link.dpExternalId||confirmed.companyExternalId!==link.companyExternalId||confirmed.providerBinding!==providerBinding)throw unlinked();
   return {...result,checkedAt:new Date().toISOString()};
 }
 return {read:(actor,query={})=>readScoped(actor,query),readChanges:(actor,query={})=>readScoped(actor,query,null,true),readManaged:(actor,linkId,query={})=>readScoped(actor,query,linkId)};
}
