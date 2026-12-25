import { createCipheriv,createDecipheriv,randomBytes } from 'node:crypto';
import { SolidesError } from './solides.service.js';
import { getSolidesDpBinding } from './solidesDpLinks.service.js';

const roles=new Set(['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','ADMIN','PROCUREMENT','DJ']);
const fail=(status,code,message)=>new SolidesError(status,code,message);
const unavailable=()=>fail(503,'DP_PUNCH_DISABLED','Registro nativo ainda em validação. Use o ponto oficial da Sólides.');
const denied=()=>fail(403,'DP_PUNCH_DENIED','Registro não liberado para este perfil.');
const uncertain=()=>fail(502,'DP_PUNCH_UNCERTAIN','Não foi possível confirmar a marcação. Confira o ponto oficial antes de tentar novamente.');
const linkSelect={id:true,dpExternalId:true,companyExternalId:true,providerBinding:true};
const validId=value=>typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value));
const validPin=value=>typeof value==='string'&&/^\d{1,16}$/.test(value);
const validCode=value=>typeof value==='string'&&/^[A-Za-z0-9-]{1,32}$/.test(value);
const keyFor=env=>/^[a-f0-9]{64}$/i.test(env.SOLIDES_DP_PUNCH_KEY||'')?Buffer.from(env.SOLIDES_DP_PUNCH_KEY,'hex'):null;
const pilot=actor=>actor?.id&&roles.has(actor.role)&&roles.has(actor.effectiveRole)&&actor.unitId;
const enabled=(actor,env)=>Boolean(pilot(actor)&&env.SOLIDES_DP_WEB_PUNCH_ENABLED==='true'&&env.SOLIDES_DP_WEB_PUNCH_CONTRACT_CONFIRMED==='true'&&keyFor(env)&&validCode(env.SOLIDES_DP_PUNCH_EMPLOYER_CODE)&&String(env.SOLIDES_DP_PUNCH_PILOT_IDS||'').split(',').map(x=>x.trim()).includes(actor.id));
const aad=(actor,link)=>Buffer.from(JSON.stringify([actor.id,actor.unitId,link.id,link.dpExternalId,link.companyExternalId,link.providerBinding]));
const seal=(credentials,key,context)=>{
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(context);
 const data=Buffer.concat([cipher.update(JSON.stringify(credentials),'utf8'),cipher.final()]);
 return [iv,cipher.getAuthTag(),data].map(x=>x.toString('base64url')).join('.');
};
const unseal=(value,key,context)=>{
 const [iv,tag,data,...extra]=String(value).split('.');if(!iv||!tag||!data||extra.length)throw Error('invalid');
 const c=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'));c.setAAD(context);c.setAuthTag(Buffer.from(tag,'base64url'));
 const result=JSON.parse(Buffer.concat([c.update(Buffer.from(data,'base64url')),c.final()]).toString('utf8'));
 if(!validCode(result.employerCode)||!validPin(result.pin))throw Error('invalid');return result;
};
export function parseWebPunch(body){
 const allowed=['requestId','confirmed','photoContent','employerCode','pin','remember','latitude','longitude'];
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k))||body.confirmed!==true||typeof body.requestId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId)||typeof body.remember!=='boolean')throw fail(400,'DP_PUNCH_INVALID','Confirme a marcação no horário atual.');
 const photo=body.photoContent;
 if(typeof photo!=='string'||photo.length<20||photo.length>360000||!/^\/9j\/[A-Za-z0-9+/=]+$/.test(photo))throw fail(400,'DP_PUNCH_PHOTO','Capture uma foto pela câmera frontal.');
 const bytes=Buffer.from(photo,'base64');if(bytes.length<100||bytes.toString('base64')!==photo||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw fail(400,'DP_PUNCH_PHOTO','A imagem da câmera não é válida.');
 const supplied=body.employerCode!==undefined||body.pin!==undefined;
 if(supplied&&(!validCode(body.employerCode)||!validPin(body.pin)))throw fail(400,'DP_PUNCH_CREDENTIALS','Informe código do empregador e PIN próprios.');
 const located=body.latitude!==undefined||body.longitude!==undefined;
 if(located&&(!Number.isFinite(body.latitude)||!Number.isFinite(body.longitude)||Math.abs(body.latitude)>90||Math.abs(body.longitude)>180))throw fail(400,'DP_PUNCH_LOCATION','Localização inválida.');
 return {requestId:body.requestId,photoContent:photo,remember:body.remember,credentials:supplied?{employerCode:body.employerCode,pin:body.pin}:null,location:located?{latitude:body.latitude,longitude:body.longitude}:{}};
}
export function createSolidesWebPunch({prisma,reader,env=process.env,now=()=>new Date()}){
 async function ownLink(actor,db=prisma){
  if(!pilot(actor))throw denied();
  const providerBinding=getSolidesDpBinding(actor,env);
  if(!providerBinding)throw denied();
  const row=await db.solidesDpLink.findFirst({where:{unitId:actor.unitId,userId:actor.id,providerBinding,user:{unitId:actor.unitId,isActive:true,role:actor.role}},select:linkSelect});
  if(!row||!validId(row.dpExternalId)||!validId(row.companyExternalId))throw denied();return row;
 }
 const whereOwn=actor=>({userId:actor.id,unitId:actor.unitId});
 return {
  async state(actor){
   if(!enabled(actor,env))return {available:false,hasCredentials:false,blocked:false};
   const link=await ownLink(actor);
   const row=await prisma.solidesDpPunchCredential.findUnique({where:{linkId:link.id},select:{encrypted:true}});
   let hasCredentials=false;
   if(row)try{unseal(row.encrypted,keyFor(env),aad(actor,link));hasCredentials=true;}catch{}
   const attempt=await prisma.solidesDpPunchAttempt.findFirst({where:{...whereOwn(actor),status:{in:['SENDING','UNKNOWN']}},select:{id:true}});
   return {available:true,hasCredentials,blocked:Boolean(attempt)};
  },
  async forget(actor){
   const link=await ownLink(actor);
   await prisma.solidesDpPunchCredential.deleteMany({where:{linkId:link.id}});
   return {forgotten:true};
  },
  async submit(actor,body){
   if(!enabled(actor,env))throw unavailable();
   const input=parseWebPunch(body),link=await ownLink(actor);
   let credentials=input.credentials;
   if(!credentials){
    const row=await prisma.solidesDpPunchCredential.findUnique({where:{linkId:link.id},select:{encrypted:true}});
    try{credentials=unseal(row?.encrypted,keyFor(env),aad(actor,link));}
    catch{throw fail(400,'DP_PUNCH_CREDENTIALS','Informe novamente o código do empregador e PIN.');}
   }
   await reader.verifyMyWebPunchCredentials(actor,link.dpExternalId,link.companyExternalId,credentials);
   const stamp=now();
   // Serialize per employee in the database, and never resend ambiguous writes.
   const attempt=await prisma.$transaction(async tx=>{
    const locks=await tx.$queryRaw`SELECT id FROM SolidesDpLink WHERE id=${link.id} FOR UPDATE`;
    if(locks.length!==1)throw denied();
    const current=await ownLink(actor,tx);
    if(current.id!==link.id||current.providerBinding!==link.providerBinding||current.dpExternalId!==link.dpExternalId||current.companyExternalId!==link.companyExternalId)throw denied();
    const existing=await tx.solidesDpPunchAttempt.findFirst({where:{...whereOwn(actor),OR:[{requestId:input.requestId},{status:{in:['SENDING','UNKNOWN']}},{createdAt:{gte:new Date(stamp.getTime()-60000)}}]},select:{id:true}});
    if(existing)throw fail(409,'DP_PUNCH_DUPLICATE','Uma marcação recente ou não confirmada precisa ser conferida na Sólides antes de repetir.');
    return tx.solidesDpPunchAttempt.create({data:{...whereOwn(actor),requestId:input.requestId,status:'SENDING',createdAt:stamp},select:{id:true}});
   });
   let result;
   try{
    result=await reader.registerMyWebPunch(actor,link.dpExternalId,link.companyExternalId,credentials,input.photoContent,input.location,stamp);
    if(!['APPROVED','PENDING'].includes(result.status)||!validId(result.punchId))throw uncertain();
    await prisma.solidesDpPunchAttempt.update({where:{id:attempt.id},data:{status:result.status,providerId:result.punchId}});
   }catch{
    await prisma.solidesDpPunchAttempt.update({where:{id:attempt.id},data:{status:'UNKNOWN'}}).catch(()=>{});
    throw uncertain();
   }
   // Retain credentials only after confirmed own registration and explicit opt-in.
   let credentialsSaved=false;
   if(input.credentials&&input.remember&&result.status==='APPROVED'){
    try{
     const encrypted=seal(credentials,keyFor(env),aad(actor,link));
     await prisma.solidesDpPunchCredential.upsert({where:{linkId:link.id},create:{linkId:link.id,encrypted},update:{encrypted}});
     credentialsSaved=true;
    }catch{}
   }
   return {status:result.status,date:result.date,nsr:result.nsr,credentialsSaved};
  }
 };
}
