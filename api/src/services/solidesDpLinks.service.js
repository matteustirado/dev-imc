import { createHmac, timingSafeEqual } from 'node:crypto';
import { SolidesError, getSolidesStatus } from './solides.service.js';
import { getSolidesGestaoBinding } from './solidesLink.service.js';
import { eligibleDpTarget, projectLinkCandidates } from './solidesDpIdentity.js';
const denied=()=>new SolidesError(403,'DP_LINK_ACCESS_DENIED','Acesso negado.');
const disabled=()=>new SolidesError(503,'DP_LINKS_DISABLED','Vínculos DP não habilitados para esta unidade.');
const conflict=()=>new SolidesError(409,'DP_LINK_REVIEW_REQUIRED','A referência mudou. Revise os vínculos novamente.');
const isManager=actor=>Boolean(actor?.id&&actor.role==='ADMIN'&&actor.effectiveRole==='ADMIN'&&actor.unitId);
const canView=actor=>isManager(actor)||Boolean(actor?.id&&actor.role==='DEVELOPER'&&actor.effectiveRole==='DEVELOPER'&&actor.unitId);
export function getSolidesDpBinding(actor,env=process.env){
 if(!getSolidesStatus(actor,env).dp.readEnabled||typeof env.JWT_SECRET!=='string'||env.JWT_SECRET.length<32)return null;
 return createHmac('sha256',env.JWT_SECRET).update(JSON.stringify(['DP',actor.unitId,env.SOLIDES_DP_COMPANY_CNPJ.replace(/\D/g,''),env.SOLIDES_DP_TOKEN.trim()])).digest('hex');
}
const selectUser={id:true,unitId:true,name:true,role:true,isActive:true};
const idsOnly=items=>items.map(({userId,gestaoExternalId,dpExternalId})=>[userId,gestaoExternalId,dpExternalId]);
export function createSolidesDpLinks({prisma,reader,env=process.env,now=()=>new Date()}){
 function bindings(actor){
  const dpBinding=getSolidesDpBinding(actor,env),gestaoBinding=getSolidesGestaoBinding(actor,env);
  if(!dpBinding||!gestaoBinding)throw disabled();
  return {dpBinding,gestaoBinding};
 }
 function version(actor,companyId,bind,candidates){
  return createHmac('sha256',env.JWT_SECRET).update(JSON.stringify([actor.unitId,companyId,bind,idsOnly(candidates)])).digest('hex');
 }
 async function candidateState(actor){
  if(!canView(actor))throw denied();
  const bind=bindings(actor);
  const official=await reader.dpIdentityPairs(actor);
  const [rhLinks,existing]=await Promise.all([
   prisma.solidesGestaoLink.findMany({where:{unitId:actor.unitId},select:{userId:true,gestaoExternalId:true,providerBinding:true,user:{select:selectUser}}}),
   prisma.solidesDpLink.findMany({where:{unitId:actor.unitId},select:{id:true,userId:true,dpExternalId:true,providerBinding:true,user:{select:selectUser}}})
  ]);
  let projected;
  try{projected=projectLinkCandidates({pairs:official.pairs,rhLinks,existing,unitId:actor.unitId,...bind})}
  catch{throw conflict();}
  return {bind,companyId:official.companyId,...projected,official:official.summary,existing,reviewVersion:version(actor,official.companyId,bind,projected.candidates)};
 }
 return {
  async preview(actor){
   const state=await candidateState(actor);
   return {candidates:state.candidates,summary:{...state.official,...state.summary},existing:state.existing.map(({id,dpExternalId,user,providerBinding})=>({id,dpExternalId,name:user?.name||'Colaborador',status:providerBinding===state.bind.dpBinding&&eligibleDpTarget(user,actor.unitId)?'linked':'revalidation_required'})),reviewVersion:state.reviewVersion,canApprove:isManager(actor)};
  },
  async approve(actor,payload){
   if(!isManager(actor))throw denied();
   if(!payload||Object.keys(payload).some(k=>!['confirmed','version'].includes(k))||payload.confirmed!==true||typeof payload.version!=='string'||!/^[0-9a-f]{64}$/.test(payload.version))throw new SolidesError(400,'DP_LINK_CONFIRM_REQUIRED','Confirme a revisão dos vínculos.');
   const state=await candidateState(actor);
   if(!timingSafeEqual(Buffer.from(payload.version,'hex'),Buffer.from(state.reviewVersion,'hex')))throw conflict();
   if(!state.candidates.length)return {linked:0};
   const time=now();
   try{
    return await prisma.$transaction(async tx=>{
     if(!await tx.user.findFirst({where:{id:actor.id,unitId:actor.unitId,role:'ADMIN',isActive:true},select:{id:true}}))throw denied();
     for(const row of state.candidates){
      const rh=await tx.solidesGestaoLink.findFirst({where:{unitId:actor.unitId,userId:row.userId,gestaoExternalId:row.gestaoExternalId,providerBinding:state.bind.gestaoBinding},select:{user:{select:selectUser}}});
      if(!eligibleDpTarget(rh?.user,actor.unitId))throw conflict();
      if(await tx.solidesDpLink.findFirst({where:{unitId:actor.unitId,OR:[{userId:row.userId},{dpExternalId:row.dpExternalId}]},select:{id:true}}))throw conflict();
      const link=await tx.solidesDpLink.create({data:{unitId:actor.unitId,userId:row.userId,dpExternalId:row.dpExternalId,companyExternalId:state.companyId,providerBinding:state.bind.dpBinding,approvedById:actor.id,approvedAt:time,verifiedAt:time},select:{id:true}});
      await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id,action:'SOLIDES_DP_LINK_APPROVED',entityType:'SolidesDpLink',entityId:link.id,details:{source:'official_identity_match'}}});
     }
     return {linked:state.candidates.length};
    });
   }catch(error){if(error?.code==='P2002')throw conflict();throw error;}
  },
  async revoke(actor,id,payload){
   if(!isManager(actor))throw denied();
   if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,191}$/.test(id)||!payload||Object.keys(payload).some(k=>!['confirmed','reason'].includes(k))||payload.confirmed!==true||typeof payload.reason!=='string'||payload.reason.trim().length<8||payload.reason.length>500)throw new SolidesError(400,'DP_LINK_CONFIRM_REQUIRED','Confirme a remoção e informe uma justificativa.');
   return prisma.$transaction(async tx=>{
    if(!await tx.user.findFirst({where:{id:actor.id,unitId:actor.unitId,role:'ADMIN',isActive:true},select:{id:true}}))throw denied();
    const result=await tx.solidesDpLink.deleteMany({where:{id,unitId:actor.unitId}});
    if(result.count!==1)throw new SolidesError(404,'DP_LINK_NOT_FOUND','Vínculo não encontrado.');
    await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id,action:'SOLIDES_DP_LINK_REVOKED',entityType:'SolidesDpLink',entityId:id,details:{reason:payload.reason.trim()}}});
    return {revoked:true};
   });
  },
  async myLinked(actor){
   if(!actor?.id||['DEVELOPER','SYSTEM','CLIENT'].includes(actor.role)||['SYSTEM','CLIENT'].includes(actor.effectiveRole))return false;
   const providerBinding=getSolidesDpBinding(actor,env);
   if(!providerBinding)return false;
   const row=await prisma.solidesDpLink.findFirst({where:{unitId:actor.unitId,userId:actor.id,providerBinding,user:{unitId:actor.unitId,isActive:true,role:{not:'DEVELOPER'}}},select:{id:true}});
   return Boolean(row);
  }
 };
}
