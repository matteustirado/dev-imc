import {createHmac,randomUUID} from 'node:crypto';
import {SolidesError} from './solides.service.js';

const BASE='https://app.solides.com/pt-BR/api/v1/';
const MAX_BYTES=4*1024*1024;
const kinds=new Set(['cargos','departamentos']);
const safeId=value=>typeof value==='string'&&/^[1-9]\d{0,15}$/.test(value)&&Number.isSafeInteger(Number(value));
const safeName=value=>typeof value==='string'&&value.trim().length>=2&&value.trim().length<=120&&!/[\u0000-\u001f\u007f]/.test(value);
const normalized=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,stable(value[key])])):value;
const protectedData=data=>Object.fromEntries(Object.entries(data).filter(([key])=>!['name','nome','updated_at','updatedAt'].includes(key)));
const version=(secret,kind,unitId,data)=>createHmac('sha256',secret).update(JSON.stringify(stable({kind,unitId,data}))).digest('hex');
const fail=(status,code,message)=>new SolidesError(status,code,message);
const denied=()=>fail(403,'CATALOG_ACCESS_DENIED','Permissão negada.');
const conflict=()=>fail(409,'CATALOG_CONFLICT','O catálogo mudou. Atualize antes de continuar.');
const unavailable=()=>fail(503,'CATALOG_WRITE_DISABLED','Edição do catálogo ainda não liberada.');
export function catalogWriteEnabled(actor,env=process.env){
 return !!actor?.unitId&&actor.unitId===env.SOLIDES_UNIT_ID&&typeof env.SOLIDES_GESTAO_UNIT_NAME==='string'&&!!env.SOLIDES_GESTAO_UNIT_NAME.trim()&&typeof env.SOLIDES_GESTAO_TOKEN==='string'&&!!env.SOLIDES_GESTAO_TOKEN.trim()&&typeof env.JWT_SECRET==='string'&&env.JWT_SECRET.length>=32&&env.SOLIDES_GESTAO_CATALOG_WRITE_ENABLED==='true';
}
const locked=new Set();
export function createSolidesCatalogEditor({prisma,reader,env=process.env,fetchImpl=globalThis.fetch,timeoutMs=10000}){
 const check=async(actor,kind)=>{
  if(!kinds.has(kind)||actor?.role!=='ADMIN'||actor.effectiveRole==='SYSTEM'||!actor.id)throw denied();
  if(!catalogWriteEnabled(actor,env))throw unavailable();
  const active=await prisma.user.findFirst({where:{id:actor.id,role:'ADMIN',unitId:actor.unitId,isActive:true},select:{id:true}});
  if(!active)throw denied();
 };
 const request=async(path,method='GET',body,external=false)=>{
  try{
   const response=await fetchImpl(new URL(path,BASE),{method,redirect:'error',signal:AbortSignal.timeout(timeoutMs),headers:{Authorization:'Token token='+env.SOLIDES_GESTAO_TOKEN,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{}),...(external?{'Target-System':'vortice'}:{})},...(body?{body:JSON.stringify(body)}:{})});
   if(!response.ok){await response.body?.cancel();return {status:response.status,data:null};}
   if(method!=='GET'){await response.body?.cancel();return {status:response.status,data:null};}
   const declared=Number(response.headers.get('content-length')||0);
   if(declared>MAX_BYTES||!response.body||!/^application\/(?:[a-z0-9.+-]+\+)?json(?:;|$)/i.test(response.headers.get('content-type')||'')){await response.body?.cancel();return {status:0,data:null};}
   const r=response.body.getReader(),chunks=[];let size=0;
   try{while(true){const {done,value}=await r.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await r.cancel();return {status:0,data:null};}chunks.push(value)}}finally{r.releaseLock()}
   return {status:response.status,data:JSON.parse(Buffer.concat(chunks,size).toString('utf8'))};
  }catch{return {status:0,data:null}}
 };
 const detail=async(kind,id)=>{
  if(!safeId(id))throw fail(400,'CATALOG_INVALID_ID','Identificador inválido.');
  const result=await request(kind+'/'+id);
  if(result.status!==200||String(result.data?.id)!==id||!safeName(result.data?.name))throw fail(502,'CATALOG_DETAIL_UNAVAILABLE','Registro oficial indisponível.');
  return result.data;
 };
 const list=(actor,kind)=>reader.gestaoCatalog(actor,kind).then(x=>x.items);
 const audit=(actor,kind,entityId,action,details)=>prisma.auditEvent.create({data:{unitId:actor.unitId,actorId:actor.id,action,entityType:'SolidesCatalog:'+kind,entityId,details}});
 const parse=(body,editing)=>{
  const allowed=editing?['name','version','confirmed','reason']:['name','confirmed','reason'];
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k))||body.confirmed!==true||!safeName(body.name)||typeof body.reason!=='string'||body.reason.trim().length<8||body.reason.trim().length>240||(editing&&(!/^[a-f0-9]{64}$/.test(body.version||''))))throw fail(400,'CATALOG_INVALID_CHANGE','Confirme o nome e a justificativa da alteração.');
  return {name:body.name.trim().replace(/\s+/g,' '),reason:body.reason.trim(),version:body.version};
 };
 return {
  async review(actor,kind,id){
   await check(actor,kind);const data=await detail(kind,id);
   return {externalId:id,name:data.name,version:version(env.JWT_SECRET,kind,actor.unitId,data)};
  },
  async save(actor,kind,id,body){
   await check(actor,kind);const input=parse(body,!!id);const key=actor.unitId+'|'+kind;
   if(locked.has(key))throw conflict();locked.add(key);
   const op=randomUUID();
   try{
    const rows=await list(actor,kind);
    if(rows.some(row=>row.externalId!==id&&normalized(row.name)===normalized(input.name)))throw fail(409,'CATALOG_DUPLICATE','Já existe um cadastro com esse nome.');
    let before=null;
    if(id){
     if(!rows.some(row=>row.externalId===id))throw conflict();
     before=await detail(kind,id);
     if(version(env.JWT_SECRET,kind,actor.unitId,before)!==input.version)throw conflict();
     if(before.name===input.name)return {verified:true,externalId:id,name:before.name};
    }
    await check(actor,kind);
    await audit(actor,kind,id||op,'SOLIDES_CATALOG_REQUESTED',{operation:op,kind,reason:input.reason,previousName:before?.name??null,name:input.name});
    let write,verified=false,externalId=id,sideEffects=false;
    if(id){
     const current=await detail(kind,id);
     if(version(env.JWT_SECRET,kind,actor.unitId,current)!==input.version)throw conflict();
     write=await request(kind+'/'+id,'PUT',{name:input.name});
     try{const after=await detail(kind,id);const afterList=await list(actor,kind);sideEffects=JSON.stringify(stable(protectedData(before)))!==JSON.stringify(stable(protectedData(after)));
      verified=[200,201,204].includes(write.status)&&after.name===input.name&&!sideEffects&&afterList.some(x=>x.externalId===id&&x.name===input.name);
     }catch{}
    }else{
     const field=kind==='cargos'?'nome':'name';
     const path='externos/'+kind;
     const pre=await request(path+'/'+op,'GET',undefined,true);
     if(pre.status!==404)throw conflict();
     write=await request(path,'POST',{externo_id:op,[field]:input.name},true);
     try{const ref=await request(path+'/'+op,'GET',undefined,true);const afterList=await list(actor,kind);const matches=afterList.filter(x=>x.name===input.name&&!rows.some(y=>y.externalId===x.externalId));verified=[200,201,204].includes(write.status)&&ref.status===200&&(ref.data?.name??ref.data?.nome)===input.name&&matches.length===1;if(verified)externalId=matches[0].externalId;}catch{}
    }
    await audit(actor,kind,externalId||op,verified?'SOLIDES_CATALOG_VERIFIED':'SOLIDES_CATALOG_REVIEW_REQUIRED',{operation:op,httpStatus:write.status,sideEffects,verified,name:input.name});
    if(!verified)throw fail(502,'CATALOG_UNVERIFIED','Resultado não confirmado. Confira o catálogo oficial antes de repetir a operação.');
    return {verified:true,externalId,name:input.name};
   }finally{locked.delete(key)}
  }
 };
}