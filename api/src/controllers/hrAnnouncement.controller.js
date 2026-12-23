import prisma from '../config/db.js';
import { formatNotificationRecord } from '../services/notification.service.js';
import { HR_ANNOUNCEMENT, canManageHrAnnouncements, parseHrAnnouncement, isAnnouncementRecipient, isSameAnnouncement } from '../services/hrAnnouncement.service.js';

const PAGE_SIZE = 25;
const select = { id: true, title: true, body: true, createdAt: true, _count: { select: { recipients: true } } };
const summarize = ({id,title,body,createdAt,_count}) => ({id,title,body,createdAt,recipientCount:_count.recipients});

export async function listHrAnnouncements(req, res) {
  if (!canManageHrAnnouncements(req.user)) return res.status(403).json({error:'Acesso restrito à gerência da unidade.'});
  const page = req.query.page === undefined ? 0 : Number(req.query.page);
  if (!Number.isInteger(page) || page < 0 || page > 500) return res.status(400).json({error:'Página inválida.'});
  try {
    const rows = await prisma.notification.findMany({
      where:{unitId:req.user.unitId,category:'SYSTEM_UPDATE',metadata:{path:'$.type',equals:HR_ANNOUNCEMENT}},
      select,orderBy:[{createdAt:'desc'},{id:'asc'}],skip:page*PAGE_SIZE,take:PAGE_SIZE+1
    });
    return res.json({items:rows.slice(0,PAGE_SIZE).map(summarize),hasNext:rows.length>PAGE_SIZE});
  } catch {
    return res.status(500).json({error:'Não foi possível consultar os comunicados.'});
  }
}

export async function publishHrAnnouncement(req, res) {
  const actor=req.user;
  if (!canManageHrAnnouncements(actor)) return res.status(403).json({error:'Acesso restrito à gerência da unidade.'});
  const data=parseHrAnnouncement(req.body);
  if (!data) return res.status(400).json({error:'Confira o título, mensagem e público.'});
  const findExisting=()=>prisma.notification.findUnique({where:{id:data.requestId},select:{...select,unitId:true,createdById:true,metadata:true}});
  const replyExisting=(existing)=>isSameAnnouncement(existing,actor,data)
    ? res.json(summarize(existing))
    : res.status(409).json({error:'Identificador de envio indisponível. Revise o comunicado.'});
  try {
    const previous=await findExisting();
    if(previous) return replyExisting(previous);
    const created=await prisma.$transaction(async tx=>{
      const staff=await tx.user.findMany({where:{unitId:actor.unitId,isActive:true},select:{id:true,unitId:true,isActive:true,role:true,username:true,password:true,staffProfile:{select:{position:true}}}});
      const recipients=staff.filter(person=>isAnnouncementRecipient(person,actor.unitId)).map(({id:userId})=>({userId}));
      if(!recipients.length)return null;
      const notice=await tx.notification.create({data:{
        id:data.requestId,unitId:actor.unitId,category:'SYSTEM_UPDATE',severity:'INFO',title:data.title,body:data.body,
        metadata:{type:HR_ANNOUNCEMENT},requiresConfirmation:false,createdById:actor.id,recipients:{create:recipients}
      },include:{createdBy:{select:{name:true}},confirmedBy:{select:{name:true}},recipients:true,_count:{select:{recipients:true}}}});
      await tx.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id,action:'HR_ANNOUNCEMENT_PUBLISHED',entityType:'Notification',entityId:notice.id,details:{recipientCount:recipients.length}}});
      return notice;
    });
    if(!created)return res.status(409).json({error:'Nenhum colaborador disponível nesta unidade.'});
    const io=req.app.get('io');
    for(const recipient of created.recipients) {
      try {io?.toUser?.(recipient.userId,'notification_new',{notification:formatNotificationRecord({...recipient,notification:created})});}catch {}
    }
    return res.status(201).json(summarize(created));
  } catch (error) {
    if(error?.code==='P2002') {
      try {const existing=await findExisting();if(existing)return replyExisting(existing);}catch {}
    }
    return res.status(500).json({error:'Não foi possível confirmar o envio. Atualize a lista ou tente novamente.'});
  }
}
