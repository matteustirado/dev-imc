import { isChatStaff, chatStaffCredentialFilter } from './staffPortalPolicy.js';
import { isStaffPortalRole, resolveEffectiveRole } from '../utils/rbac.js';

const kinds = new Set(['survey', 'onboarding', 'training', 'pdi']);
const fail = (status, code) => Object.assign(new Error(code), { status, code });
const deny = () => fail(403, 'Acesso não autorizado.');
const missing = () => fail(404, 'Registro não encontrado.');
const conflict = () => fail(409, 'O registro mudou. Atualize antes de continuar.');
const bad = message => fail(400, message);
const clean = (v, max, min = 1) => {
  if (typeof v !== 'string' || v.trim().length < min || v.trim().length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) throw bad('Preencha os campos corretamente.');
  return v.trim();
};
const object = (body, keys) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !keys.includes(k))) throw bad('Dados inválidos.');
};
const id = value => {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value)) throw bad('Identificador inválido.');
  return value;
};
const programKind = value => {
  if (!kinds.has(value)) throw bad('Categoria inválida.');
  return value;
};
const employee = actor => {
  if (!actor?.id || !actor.unitId || actor.isActive !== true || !(actor.role==='NONE'||isStaffPortalRole(actor.role)) || actor.effectiveRole === 'SYSTEM' || resolveEffectiveRole(actor.role, actor.position) === 'SYSTEM' || (actor.role === 'NONE' && !actor.limitedPortalAccess)) throw deny();
};
const manager = actor => {
  employee(actor);
  if (actor.role !== 'ADMIN' || actor.effectiveRole !== 'ADMIN') throw deny();
};
const page = value => {
  if (value === undefined) return 0;
  if (typeof value !== 'string' || !/^\d{1,4}$/.test(value)) throw bad('Página inválida.');
  return Number(value);
};
const staffSelect = { id: true, name: true, role: true, unitId: true, isActive: true, username: true, password: true, staffProfile: { select: { position: true } } };
const programFields = { id: true, kind: true, title: true, description: true, items: true, status: true, createdAt: true, closedAt: true, dueAt: true };
const employeeFields = { id: true, name: true };
const assignmentFields = { id: true, status: true, answer: true, submittedAt: true, verifiedAt: true };
const suggestionFields = { id: true, title: true, content: true, status: true, reply: true, createdAt: true, reviewedAt: true };
const audit = (tx, actor, action, entityType, entityId, details = {}) => tx.auditEvent.create({ data: { unitId: actor.unitId, actorId: actor.id, action, entityType, entityId, details } });
const transactional = async (db, fn) => {
  try { return await db.$transaction(fn, { isolationLevel: 'Serializable' }); }
  catch (e) { if (['P2002','P2034'].includes(e?.code)) throw conflict(); throw e; }
};
const paged = (rows, size) => ({ items: rows.slice(0, size), hasMore: rows.length > size });
const employeeFilter = actor => ({ unitId: actor.unitId, isActive: true, ...chatStaffCredentialFilter });
const eligible = async (tx, actor, ids) => {
  const rows = await tx.user.findMany({ where: { ...employeeFilter(actor), ...(ids ? { id: { in: ids } } : {}) }, select: staffSelect, ...(ids ? {} : { take: 501 }), orderBy: { name: 'asc' } });
  if(!ids&&rows.length>500)throw bad("Lista extensa. Consulte o RH.");
  return rows.filter(r => r.unitId === actor.unitId && isChatStaff(r));
};
const selections = value => {
  if (!Array.isArray(value) || !value.length || value.length > 100) throw bad('Selecione entre 1 e 100 colaboradores.');
  const ids = value.map(id);
  if (new Set(ids).size !== ids.length) throw bad('Colaboradores duplicados.');
  return ids;
};
const programInput = (kind, body) => {
  object(body, ['title','description','items','employeeIds','confirmed','dueDate']);
  if (body.confirmed !== true) throw bad('Confirme a publicação.');
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 20) throw bad('Inclua entre 1 e 20 itens.');
  let dueAt=null;
  if(body.dueDate!==undefined&&body.dueDate!==''){
    if(typeof body.dueDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.dueDate))throw bad('Informe um prazo válido.');
    dueAt=new Date(body.dueDate+'T12:00:00Z');
    if(!Number.isFinite(dueAt.getTime())||dueAt.toISOString().slice(0,10)!==body.dueDate)throw bad('Informe um prazo válido.');
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date());
    if(body.dueDate<today)throw bad('O prazo não pode ser anterior a hoje.');
  }
  if(kind==='pdi'&&!dueAt)throw bad('Informe o prazo do PDI.');
  return { dueAt,title: clean(body.title,120,2), description: clean(body.description ?? '',2000,0), items: body.items.map(v => clean(v,500)), employeeIds: selections(body.employeeIds), kind };
};
const assignmentAnswer = (row, body) => {
  object(body, ['answer','submit']);
  if (typeof body.submit !== 'boolean' || !Array.isArray(row.program.items) || !Array.isArray(body.answer) || body.answer.length !== row.program.items.length) throw bad('Respostas inválidas.');
  if (row.program.kind === 'survey') {
    if (!body.submit) throw bad('Pesquisas devem ser enviadas integralmente.');
    return { answer: body.answer.map(v => clean(v,1000)), status: 'SUBMITTED' };
  }
  if (!body.answer.every(v => typeof v === 'boolean') || (body.submit && !body.answer.every(Boolean))) throw bad('Conclua todos os itens antes de enviar.');
  return { answer: body.answer, status: body.submit ? 'SUBMITTED' : 'IN_PROGRESS' };
};

export function createNativeHrService(db) {
  return {
    async readiness(actor) {
      employee(actor);
      await Promise.all([db.hrProgram.count({where:{unitId:actor.unitId}}),db.hrSuggestion.count({where:{unitId:actor.unitId,authorId:actor.id}}),db.hrAssignment.count({where:{employeeId:actor.id,program:{unitId:actor.unitId}}})]);
      return {available:true};
    },
    async mine(actor, kind, pageValue) {
      employee(actor); const skip=page(pageValue)*30;
      if (kind === 'suggestion') return paged(await db.hrSuggestion.findMany({ where: { unitId: actor.unitId, authorId: actor.id }, select: suggestionFields, orderBy: [{ createdAt:'desc' },{ id:'desc' }], skip, take:31 }),30);
      programKind(kind);
      return paged(await db.hrAssignment.findMany({ where: { employeeId: actor.id, program:{unitId:actor.unitId,kind} }, select:{...assignmentFields,program:{select:programFields}}, orderBy:[{program:{createdAt:'desc'}},{id:'desc'}], skip, take:31 }),30);
    },
    async employees(actor) {
      manager(actor);
      const rows=await eligible(db,actor);
      if (rows.length>500) throw bad('Lista extensa. Consulte o RH.');
      return rows.map(({id,name})=>({id,name}));
    },
    async management(actor,kind,pageValue) {
      manager(actor);const skip=page(pageValue)*20;
      if(kind==='suggestion')return paged(await db.hrSuggestion.findMany({where:{unitId:actor.unitId,author:{unitId:actor.unitId}},select:{...suggestionFields,author:{select:employeeFields}},orderBy:[{createdAt:'desc'},{id:'desc'}],skip,take:21}),20);
      programKind(kind);
      return paged(await db.hrProgram.findMany({where:{unitId:actor.unitId,kind},select:{...programFields,assignments:{where:{employee:{unitId:actor.unitId}},select:{...assignmentFields,employee:{select:employeeFields}},orderBy:{employee:{name:'asc'}}}},orderBy:[{createdAt:'desc'},{id:'desc'}],skip,take:21}),20);
    },
    async publish(actor, kind, body) {
      manager(actor);programKind(kind);const input=programInput(kind,body);
      return transactional(db,async tx=>{
        const roster=await eligible(tx,actor,input.employeeIds);
        if(roster.length!==input.employeeIds.length)throw bad('Um ou mais colaboradores não estão habilitados nesta unidade.');
        const row=await tx.hrProgram.create({data:{unitId:actor.unitId,createdById:actor.id,kind,title:input.title,description:input.description,items:input.items,dueAt:input.dueAt,assignments:{create:input.employeeIds.map(employeeId=>({employeeId}))}},select:programFields});
        await audit(tx,actor,'HR_PROGRAM_PUBLISHED','HrProgram',row.id,{kind,participantCount:input.employeeIds.length});
        return row;
      });
    },
    async close(actor,kind,programId,body) {
      manager(actor);programKind(kind);id(programId);object(body,['confirmed']);if(body.confirmed!==true)throw bad('Confirme o encerramento.');
      return transactional(db,async tx=>{
        const found=await tx.hrProgram.findFirst({where:{id:programId,kind,unitId:actor.unitId},select:{id:true,status:true}});if(!found)throw missing();
        if(found.status==='CLOSED')return {status:'CLOSED'};
        const updated=await tx.hrProgram.updateMany({where:{id:programId,unitId:actor.unitId,kind,status:'OPEN'},data:{status:'CLOSED',closedAt:new Date()}});
        if(updated.count!==1)throw conflict();
        await audit(tx,actor,'HR_PROGRAM_CLOSED','HrProgram',programId,{kind});
        return {status:'CLOSED'};
      });
    },
    async submit(actor, assignmentId, body) {
      employee(actor);id(assignmentId);
      return transactional(db,async tx=>{
        const scope={id:assignmentId,employeeId:actor.id,program:{unitId:actor.unitId}};
        const row=await tx.hrAssignment.findFirst({where:scope,select:{id:true,status:true,program:{select:{kind:true,items:true,status:true}}}});
        if(!row)throw missing();if(row.program.status!=='OPEN'||!['PENDING','IN_PROGRESS'].includes(row.status))throw conflict();
        const parsed=assignmentAnswer(row,body);
        const updated=await tx.hrAssignment.updateMany({where:{...scope,status:{in:['PENDING','IN_PROGRESS']},program:{unitId:actor.unitId,status:'OPEN'}},data:{...parsed,submittedAt:parsed.status==='SUBMITTED'?new Date():null}});
        if(updated.count!==1)throw conflict();
        await audit(tx,actor,parsed.status==='SUBMITTED'?'HR_ASSIGNMENT_SUBMITTED':'HR_ASSIGNMENT_PROGRESS','HrAssignment',assignmentId,{kind:row.program.kind});
        return {status:parsed.status};
      });
    },
    async verify(actor, assignmentId, body) {
      manager(actor);id(assignmentId);object(body,['confirmed']);if(body.confirmed!==true)throw bad('Confirme a verificação.');
      return transactional(db,async tx=>{
        const scope={id:assignmentId,program:{unitId:actor.unitId,kind:{in:['onboarding','training','pdi']}},employee:{unitId:actor.unitId}};
        const row=await tx.hrAssignment.findFirst({where:scope,select:{id:true,status:true}});if(!row)throw missing();
        if(row.status==='VERIFIED')return {status:'VERIFIED'};
        if(row.status!=='SUBMITTED')throw conflict();
        const updated=await tx.hrAssignment.updateMany({where:{...scope,status:'SUBMITTED'},data:{status:'VERIFIED',verifiedAt:new Date(),verifierId:actor.id}});
        if(updated.count!==1)throw conflict();
        await audit(tx,actor,'HR_ASSIGNMENT_VERIFIED','HrAssignment',assignmentId);
        return {status:'VERIFIED'};
      });
    },
    async suggest(actor, body) {
      employee(actor);object(body,['title','content','confirmed']);if(body.confirmed!==true)throw bad('Confirme o envio.');
      const title=clean(body.title,120,2),content=clean(body.content,3000,2);
      return transactional(db,async tx=>{
        const row=await tx.hrSuggestion.create({data:{unitId:actor.unitId,authorId:actor.id,title,content},select:suggestionFields});
        await audit(tx,actor,'HR_SUGGESTION_CREATED','HrSuggestion',row.id);
        return row;
      });
    },
    async reviewSuggestion(actor, suggestionId, body) {
      manager(actor);id(suggestionId);object(body,['status','reply','confirmed']);
      if(body.confirmed!==true||!['REVIEWED','ACCEPTED','DECLINED'].includes(body.status))throw bad('Informe uma decisão válida.');
      const reply=clean(body.reply,2000);
      return transactional(db,async tx=>{
        const scope={id:suggestionId,unitId:actor.unitId,author:{unitId:actor.unitId}};
        const row=await tx.hrSuggestion.findFirst({where:scope,select:{id:true,status:true}});if(!row)throw missing();
        if(row.status!=='PENDING')throw conflict();
        const updated=await tx.hrSuggestion.updateMany({where:{...scope,status:'PENDING'},data:{status:body.status,reply,reviewedAt:new Date(),reviewerId:actor.id}});
        if(updated.count!==1)throw conflict();
        await audit(tx,actor,'HR_SUGGESTION_REVIEWED','HrSuggestion',suggestionId,{status:body.status});
        return {status:body.status};
      });
    }
  };
}