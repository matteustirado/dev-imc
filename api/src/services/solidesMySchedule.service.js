import {SolidesError} from './solides.service.js';
import {getSolidesDpBinding} from './solidesDpLinks.service.js';

const roles=new Set(['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','PROCUREMENT','DJ','ADMIN']);
const denied=()=>new SolidesError(403,'DP_SCHEDULE_DENIED','Acesso negado.');
const unlinked=()=>new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');

export function createSolidesMySchedule({prisma,reader,env=process.env}){
 return {
  async read(actor,query={}){
   if(!actor?.id||!actor.unitId||!roles.has(actor.role)||!roles.has(actor.effectiveRole))throw denied();
   if(Object.keys(query).length)throw new SolidesError(400,'INVALID_QUERY','Não são aceitos filtros de colaborador.');
   const providerBinding=getSolidesDpBinding(actor,env);
   if(!providerBinding)throw unlinked();
   const where={unitId:actor.unitId,userId:actor.id,providerBinding,user:{unitId:actor.unitId,isActive:true,role:{in:[...roles]}}};
   const select={id:true,dpExternalId:true,companyExternalId:true,providerBinding:true};
   const link=await prisma.solidesDpLink.findFirst({where,select});
   if(!link)throw unlinked();
   const result=await reader.myWeeklySchedule(actor,link.dpExternalId,link.companyExternalId);
   const confirmed=await prisma.solidesDpLink.findFirst({where:{...where,id:link.id,dpExternalId:link.dpExternalId,companyExternalId:link.companyExternalId},select});
   if(!confirmed||confirmed.id!==link.id||confirmed.dpExternalId!==link.dpExternalId||confirmed.companyExternalId!==link.companyExternalId||confirmed.providerBinding!==providerBinding)throw unlinked();
   return {...result,checkedAt:new Date().toISOString()};
  }
 };
}
