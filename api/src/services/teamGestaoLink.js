import { createSolidesReader, SolidesError } from './solides.service.js';
import { getSolidesGestaoBinding } from './solidesLink.service.js';

const norm = value => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR') : '';
const fail = (status,code,message) => new SolidesError(status,code,message);
const denied = () => fail(403,'LINK_ACCESS_DENIED','Somente a Gerência pode vincular colaboradores da Sólides.');
const conflict = () => fail(409,'LINK_ALREADY_EXISTS','O colaborador ou acesso já possui outro vínculo. Revise em Integrações.');

export async function prepareTeamGestaoLink({ actor, data, role, reader = createSolidesReader(), env = process.env }) {
  const externalId = data.gestaoExternalId;
  if (externalId === undefined || externalId === null || externalId === '') return null;
  if (actor?.role !== 'ADMIN' || (actor.effectiveRole && actor.effectiveRole !== 'ADMIN') || role === 'DEVELOPER') throw denied();
  if (typeof externalId !== 'string' || !/^[1-9]\d{0,17}$/.test(externalId) || data.gestaoLinkConfirmed !== true) {
    throw fail(400,'INVALID_LINK','Selecione e confirme o colaborador oficial.');
  }
  const providerBinding = getSolidesGestaoBinding(actor,env);
  if (!providerBinding) throw fail(503,'SOLIDES_LINKS_DISABLED','Integração não habilitada para esta unidade.');
  const detail = await reader.getGestaoDetail(actor,externalId);
  if (!detail?.profile?.name || !norm(data.name) || norm(detail.profile.name) !== norm(data.name)) {
    throw fail(409,'IDENTITY_MISMATCH','O nome precisa corresponder ao cadastro oficial. Revise o vínculo em Integrações se houver divergência.');
  }
  return { externalId,providerBinding,verifiedAt:new Date() };
}

export async function attachTeamGestaoLink(tx,{ actor, member, link, env = process.env }) {
  if (!link) return null;
  if (actor?.role !== 'ADMIN' || (actor.effectiveRole && actor.effectiveRole !== 'ADMIN') || member?.role === 'DEVELOPER' || member?.unitId !== actor.unitId || !member?.isActive || getSolidesGestaoBinding(actor,env) !== link.providerBinding) throw denied();
  const approver = await tx.user.findFirst({where:{id:actor.id,unitId:actor.unitId,role:'ADMIN',isActive:true},select:{id:true}});
  if (!approver) throw denied();
  const existing = await tx.solidesGestaoLink.findMany({where:{unitId:actor.unitId,OR:[{userId:member.id},{gestaoExternalId:link.externalId}]},select:{id:true,userId:true,gestaoExternalId:true,providerBinding:true}});
  if (existing.length) {
    if (existing.length === 1 && existing[0].userId === member.id && existing[0].gestaoExternalId === link.externalId && existing[0].providerBinding === link.providerBinding) return existing[0];
    throw conflict();
  }
  try {
    const record=await tx.solidesGestaoLink.create({data:{unitId:actor.unitId,userId:member.id,gestaoExternalId:link.externalId,providerBinding:link.providerBinding,approvedById:actor.id,approvedAt:link.verifiedAt,verifiedAt:link.verifiedAt},select:{id:true}});
    await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id,action:'SOLIDES_GESTAO_LINK_APPROVED',entityType:'SolidesGestaoLink',entityId:record.id,details:{userId:member.id,gestaoExternalId:link.externalId,reason:'Vínculo confirmado na gestão de acessos.'}}});
    return record;
  } catch(error) { if(error?.code==='P2002') throw conflict(); throw error; }
}