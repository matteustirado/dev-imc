import {createSolidesDpLinks} from '../services/solidesDpLinks.service.js';
import {createSolidesMySchedule} from '../services/solidesMySchedule.service.js';
import {createSolidesMyWorktime} from '../services/solidesMyWorktime.service.js';
import prisma from '../config/db.js';
import {createSolidesJourneyReport} from '../services/solidesJourneyReport.service.js';
import {createSolidesWebPunch} from '../services/solidesWebPunch.service.js';
import {createSolidesDpRequests} from '../services/solidesDpRequests.service.js';
import { createSolidesReader, SolidesError } from '../services/solides.service.js';

import { createSolidesLinkService, getSolidesGestaoBinding } from '../services/solidesLink.service.js';
import { createSolidesProfileService } from '../services/solidesProfile.service.js';
import { createSolidesCatalogEditor,catalogWriteEnabled } from '../services/solidesCatalog.service.js';

const reader = createSolidesReader();
const links = createSolidesLinkService({ prisma, reader });
const dpLinks = createSolidesDpLinks({prisma,reader});
const mySchedule = createSolidesMySchedule({prisma,reader});
const myWorktime = createSolidesMyWorktime({prisma,reader});
const journeyReport=createSolidesJourneyReport({worktime:myWorktime,schedule:mySchedule});
const dpRequests=createSolidesDpRequests({prisma,reader});
const webPunch=createSolidesWebPunch({prisma,reader});
const profiles = createSolidesProfileService({ prisma, reader });
const catalogEditor = createSolidesCatalogEditor({ prisma, reader });

const run = handler => async (req, res) => {
  try {
    return res.json(await handler(req));
  } catch (error) {
    if (error instanceof SolidesError) {
      return res.status(error.status).json({ code: error.code, error: error.message });
    }
    return res.status(500).json({ code: 'SOLIDES_INTERNAL_ERROR', error: 'Não foi possível consultar a integração.' });
  }
};

export const solidesStatus = run(req => {const status=reader.status(req.user);return {...status,gestao:{...status.gestao,catalogWriteAvailable:catalogWriteEnabled(req.user)}}});
export const mySolidesStatus = run(async req => {
  const status=reader.myStatus(req.user);
  const [gestaoLinked,dpLinked]=await Promise.all([links.myLinked(req.user),dpLinks.myLinked(req.user)]);
  return {...status,status:dpLinked?'linked':status.status,gestaoLinked,dpLinked};
});
export const solidesJourneyReport=run(req=>journeyReport.read(req.user,req.query));
export const solidesManagedSchedule = run(req=>mySchedule.readManaged(req.user,req.params.linkId,req.query));
export const solidesMyScheduleChanges=run(req=>mySchedule.readChanges(req.user,req.query));
export const solidesMySchedule = run(req=>mySchedule.read(req.user,req.query));
export const solidesMyHistory = run(req=>myWorktime.read(req.user,'history',req.query));
export const solidesMyBalance = run(req=>myWorktime.read(req.user,'balance',req.query));
export const solidesWebPunchState=run(req=>webPunch.state(req.user));
export const solidesWebPunchSubmit=run(req=>webPunch.submit(req.user,req.body));
export const solidesWebPunchForget=run(req=>webPunch.forget(req.user));
export const solidesMyRequestReasons=run(req=>dpRequests.reasons(req.user));
export const solidesMyRequestSubmit=run(req=>dpRequests.submit(req.user,req.body));
export const solidesMyAdjustments = run(req=>myWorktime.read(req.user,'adjustments',req.query));
export const solidesAdjustmentTargets = run(req=>myWorktime.managedTargets(req.user));
export const solidesManagedHistory = run(req=>myWorktime.readManaged(req.user,req.params.linkId,req.query,'history'));
export const solidesManagedBalance = run(req=>myWorktime.readManaged(req.user,req.params.linkId,req.query,'balance'));
export const solidesManagedAdjustments = run(req=>myWorktime.readManaged(req.user,req.params.linkId,req.query));
export const solidesDPLinkPreview = run(req => dpLinks.preview(req.user));
export const solidesDPLinkApprove = run(req => dpLinks.approve(req.user,req.body));
export const solidesDPLinkRevoke = run(req => dpLinks.revoke(req.user,req.params.id,req.body));
export const solidesMyProfiler = run(async req=>{
  const actor=req.user;
  if(!actor?.id||['DEVELOPER','SYSTEM','CLIENT'].includes(actor.role)||['SYSTEM','CLIENT'].includes(actor.effectiveRole))throw new SolidesError(403,'PROFILE_ACCESS_DENIED','Acesso negado.');
  const binding=getSolidesGestaoBinding(actor,process.env);
  if(!binding)throw new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
  const link=await prisma.solidesGestaoLink.findFirst({where:{unitId:actor.unitId,userId:actor.id,providerBinding:binding,user:{unitId:actor.unitId,isActive:true,role:{not:'DEVELOPER'}}},select:{gestaoExternalId:true}});
  if(!link)throw new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
  const result=await reader.myProfiler(actor,link.gestaoExternalId);
  const confirmed=await prisma.solidesGestaoLink.findFirst({where:{unitId:actor.unitId,userId:actor.id,providerBinding:binding,gestaoExternalId:link.gestaoExternalId,user:{unitId:actor.unitId,isActive:true}},select:{id:true}});
  if(!confirmed)throw new SolidesError(404,'LINK_REQUIRED','Vínculo com a Sólides necessário.');
  return result;
});
export const solidesGestaoConnection = run(req => reader.connection(req.user, 'gestao'));
export const solidesDPConnection = run(req => reader.connection(req.user, 'dp'));
export const solidesCollaborators = run(async req => {
  const result = await reader.collaborators(req.user, req.query);
  const binding = getSolidesGestaoBinding(req.user, process.env);
  const records = binding && result.items.length ? await prisma.solidesGestaoLink.findMany({
    where: { unitId: req.user.unitId, gestaoExternalId: { in: result.items.map(item => item.externalId) } },
    select: { id: true, userId: true, gestaoExternalId: true, providerBinding: true, verifiedAt: true,
      user: { select: { unitId: true, isActive: true, role: true } } }
  }) : [];
  const byId = new Map(records.map(({providerBinding, user, gestaoExternalId, ...record}) => [gestaoExternalId, {
    ...record, status: providerBinding === binding && user?.unitId === req.user.unitId && user?.isActive && user.role !== 'DEVELOPER'
      ? 'linked' : 'revalidation_required'
  }]));
  return { ...result, linksAvailable: Boolean(binding), checkedAt: new Date().toISOString(),
    items: result.items.map(item => ({ ...item, link: byId.get(item.externalId) || null })) };
});
export const solidesDPDirectory = run(req => reader.dpDirectory(req.user, req.query));
export const solidesDPCatalog = run(req => reader.dpCatalog(req.user, req.params.catalog, req.query));

export const solidesListLinks = run(req => links.list(req.user, req.query));
export const solidesApproveLink = run(req => links.approve(req.user, req.body));
export const solidesRevokeLink = run(req => links.revoke(req.user, req.params.id, req.body));

export const solidesGestaoInsights = run(req => reader.gestaoInsights(req.user));
export const solidesPeopleRecords = run(req => reader.peopleRecords(req.user,req.params.kind,req.query));
export const solidesGestaoCatalogWages = run(req=>reader.gestaoCatalogWages(req.user));
export const solidesGestaoCatalog = run(req => reader.gestaoCatalog(req.user, req.params.catalog));
export const solidesCatalogReview = run(req => catalogEditor.review(req.user,req.params.catalog,req.params.id));
export const solidesCatalogCreate = run(req => catalogEditor.save(req.user,req.params.catalog,null,req.body));
export const solidesCatalogEdit = run(req => catalogEditor.save(req.user,req.params.catalog,req.params.id,req.body));
export const solidesGestaoProfile = run(req => profiles.get(req.user, req.params.id));
export const solidesGestaoProfileApprove = run(req => profiles.approve(req.user, req.params.id, req.body));
