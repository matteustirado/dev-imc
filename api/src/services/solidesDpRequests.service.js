import { createHmac } from 'node:crypto';
import { SolidesError } from './solides.service.js';
import { getSolidesDpBinding } from './solidesDpLinks.service.js';
import { parseWorktimePeriod } from './solidesMyWorktime.service.js';

const storedRoles=['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','ADMIN'];
const roles=new Set([...storedRoles,'PROCUREMENT','DJ']);
const error=(status,code,message)=>new SolidesError(status,code,message);
export function createSolidesDpRequests({prisma,reader,env=process.env,now=()=>new Date()}){
 const enabled=()=>env.SOLIDES_DP_REQUEST_WRITE_ENABLED==='true'&&env.SOLIDES_DP_REQUEST_CONTRACT_CONFIRMED==='true';
 async function ownLink(actor){
  if(!actor?.id||!actor.unitId||!storedRoles.includes(actor.role)||!roles.has(actor.effectiveRole))throw error(403,'DP_REQUEST_DENIED','Acesso negado.');
  const binding=getSolidesDpBinding(actor,env);
  if(!binding)throw error(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
  const link=await prisma.solidesDpLink.findFirst({where:{unitId:actor.unitId,userId:actor.id,providerBinding:binding,user:{unitId:actor.unitId,isActive:true,role:actor.role}},select:{id:true,dpExternalId:true,companyExternalId:true,providerBinding:true}});
  if(!link)throw error(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
  return link;
 }
 return {
  async reasons(actor){const link=await ownLink(actor);const items=await reader.myDpRequestReasons(actor,link.dpExternalId,link.companyExternalId);return {items,writeAvailable:enabled()};},
  async submit(actor,payload){
   if(!enabled())throw error(503,'DP_REQUEST_WRITE_DISABLED','Envio oficial ainda em validação.');
   if(!payload||Object.keys(payload).sort().join(',')!=='confirmed,from,reasonId,to'||payload.confirmed!==true||typeof payload.reasonId!=='string'||!/^\d{1,15}$/.test(payload.reasonId))throw error(400,'INVALID_DP_REQUEST','Confirme o motivo e período da solicitação.');
   const period=parseWorktimePeriod({from:payload.from,to:payload.to},now(),true);
   const link=await ownLink(actor);
   const reasons=await reader.myDpRequestReasons(actor,link.dpExternalId,link.companyExternalId);
   if(!reasons.some(r=>r.id===payload.reasonId))throw error(400,'INVALID_DP_REASON','Motivo não disponível para solicitação.');
   const requestKey=createHmac('sha256',env.JWT_SECRET).update(JSON.stringify([link.dpExternalId,link.companyExternalId,payload.reasonId,period.from,period.to])).digest('hex');
   const confirmed=await ownLink(actor);
   if(confirmed.id!==link.id||confirmed.providerBinding!==link.providerBinding||confirmed.dpExternalId!==link.dpExternalId||confirmed.companyExternalId!==link.companyExternalId)throw error(409,'DP_LINK_CHANGED','Vínculo alterado; revise a solicitação.');
   // Record before external POST; duplicate/ambiguous results are NEVER retried.
   let row;
   try{row=await prisma.solidesDpRequest.create({data:{unitId:actor.unitId,userId:actor.id,providerBinding:link.providerBinding,requestKey,status:'SENDING'},select:{id:true}});}catch(e){if(e?.code==='P2002')throw error(409,'DP_REQUEST_DUPLICATE','Solicitação já registrada ou em conferência. Consulte a Sólides antes de repetir.');throw e;}
   try {
    const result=await reader.registerMyDpRequest(actor,link.dpExternalId,link.companyExternalId,period,payload.reasonId);
    await prisma.solidesDpRequest.update({where:{id:row.id},data:{status:'SENT',providerId:result.id}});
    return {status:'PENDENTE',id:result.id};
   }catch{
    await prisma.solidesDpRequest.update({where:{id:row.id},data:{status:'UNKNOWN'}}).catch(()=>{});
    throw error(502,'DP_REQUEST_UNCERTAIN','Não foi possível confirmar o envio. Não repita: confira a solicitação na Sólides DP.');
   }
  }
 };
}