import { pathToFileURL } from 'node:url';

const dpBase = 'https://employer.tangerino.com.br/';
const rhBase = 'https://app.solides.com/pt-BR/api/v1/';
const pageSize = 100;
const maxPages = 100;
const maxBytes = 4 * 1024 * 1024;
const fail = code => { throw new Error(code); };
const id = value => (typeof value !== 'number' || Number.isSafeInteger(value)) && /^[1-9]\d{0,15}$/.test(String(value ?? '')) ? String(value) : null;
const name = value => typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g,' ') : '';
const norm = value => name(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const dateOnly = value => {
  if(typeof value!=='string')return null;
  const iso=/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  const br=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const d=iso?iso.slice(1).join('-'):br?[br[3],br[2],br[1]].join('-'):null;
  if(!d)return null;
  const time=new Date(d+'T00:00:00Z');
  return Number.isFinite(time.getTime())&&time.toISOString().slice(0,10)===d?d:null;
};
const digits = value => typeof value === 'string' ? value.replace(/\D/g,'') : '';
export function cpf(value) {
  const d=digits(value);
  if(!/^\d{11}$/.test(d)||/^(\d)\1+$/.test(d)) return null;
  for(let n=9;n<11;n++){
    const total=[...d.slice(0,n)].reduce((sum,ch,i)=>sum+Number(ch)*(n+1-i),0);
    const check=(total*10)%11;
    if((check===10?0:check)!==Number(d[n])) return null;
  }
  return d;
}
const rawToken = value => typeof value==='string'&&/^[\x21-\x7e]{8,4096}$/.test(value.trim()) ? value.trim() : null;
async function request(base,path,auth,query={},fetchImpl=fetch) {
  const url=new URL(path,base);
  for(const [key,value] of Object.entries(query)) url.searchParams.set(key,String(value));
  const response=await fetchImpl(url,{method:'GET',headers:{Authorization:auth,Accept:'application/json, text/plain'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)fail('PROVIDER_HTTP_'+response.status);
  if(!response.body)fail('PROVIDER_EMPTY');
  const reader=response.body.getReader(),chunks=[];let bytes=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes)fail('PROVIDER_OVERSIZE');chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  const content=Buffer.concat(chunks).toString('utf8');
  if(path==='test'){
    if(!content.trim()||content.length>500||content.startsWith('<'))fail('INVALID_TEST_RESPONSE');
    return true;
  }
  try{return JSON.parse(content)}catch{fail('INVALID_JSON')}
}
export function selectCompany(rows,cnpj) {
  if(!Array.isArray(rows))fail('INVALID_COMPANY_RESPONSE');
  const matches=rows.filter(r=>digits(r?.cnpj)===cnpj);
  if(matches.length!==1||!id(matches[0].id))fail('COMPANY_NOT_UNIQUE');
  return id(matches[0].id);
}
export function projectDp(rows,companyId) {
  const seen=new Set(),list=[];
  let outside=0,unassigned=0,unknown=0;
  for(const r of rows){
    const employeeId=id(r?.id);
    if(!employeeId||seen.has(employeeId))fail('INVALID_DP_EMPLOYEE_ID');
    seen.add(employeeId);
    const branch=id(r.company?.id);
    if(!branch){unassigned++;continue;}
    if(branch!==companyId){outside++;continue;}
    if(typeof r.fired!=='boolean'){unknown++;continue;}
    if(r.fired)continue;
    list.push({id:employeeId,cpf:cpf(r.cpf),name:name(r.name),job:name(r.jobRoleDTO?.description),workplace:name(r.currentWorkplaceDTO?.name),managerId:id(r.lastManager?.employee?.id),schedule:Boolean(id(r.currentWorkSchedule?.id)),admission:dateOnly(r.admissionDate),recordsPunch:typeof r.recordsPunch==='boolean'?r.recordsPunch:null});
  }
  return {list,outside,unassigned,unknown};
}
export function projectRh(rows,unitName) {
  const list=[],seen=new Set();let outside=0,unassigned=0,unknown=0;
  for(const r of rows){
    const employeeId=id(r?.id);
    if(!employeeId||seen.has(employeeId))fail('INVALID_RH_EMPLOYEE_ID');
    seen.add(employeeId);
    if(!name(r.unity?.name)){unassigned++;continue;}
    if(norm(r.unity.name)!==norm(unitName)){outside++;continue;}
    if(typeof r.active!=='boolean'){unknown++;continue;}
    if(!r.active)continue;
    list.push({id:employeeId,cpf:cpf(r.idNumber),name:name(r.name),job:name(r.position?.name),department:name(r.departament?.name),managerId:id(r.senior?.id),admission:dateOnly(r.dateAdmission)});
  }
  return {list,outside,unassigned,unknown};
}
const group = list => {
  const map=new Map();let missing=0;
  for(const row of list){if(!row.cpf){missing++;continue;}const bucket=map.get(row.cpf)||[];bucket.push(row);map.set(row.cpf,bucket);}
  return {map,missing,duplicates:[...map.values()].filter(bucket=>bucket.length>1).length};
};
export function compare(dp,rh) {
  const d=group(dp.list),r=group(rh.list);
  const dpIds=new Set(dp.list.map(x=>x.id)),rhIds=new Set(rh.list.map(x=>x.id));
  const out={dpActive:dp.list.length,rhActive:rh.list.length,dpOutsideCompany:dp.outside,dpMissingCompany:dp.unassigned,dpUnknownStatus:dp.unknown,rhOutsideUnit:rh.outside,rhMissingUnit:rh.unassigned,rhUnknownStatus:rh.unknown,dpWithoutValidCpf:d.missing,rhWithoutValidCpf:r.missing,dpDuplicateCpf:d.duplicates,rhDuplicateCpf:r.duplicates,matchedUniqueCpf:0,dpOnlyCpf:0,rhOnlyCpf:0,ambiguousCpf:0,nameDifferences:0,jobDifferences:0,admissionDifferences:0,comparableAdmissions:0,comparableManagers:0,managerDifferences:0,dpMissingJob:dp.list.filter(x=>!x.job).length,rhMissingJob:rh.list.filter(x=>!x.job).length,dpWithWorkplace:dp.list.filter(x=>x.workplace).length,rhWithDepartment:rh.list.filter(x=>x.department).length,dpWithInternalManager:dp.list.filter(x=>dpIds.has(x.managerId)&&x.managerId!==x.id).length,rhWithInternalManager:rh.list.filter(x=>rhIds.has(x.managerId)&&x.managerId!==x.id).length,dpWithSchedule:dp.list.filter(x=>x.schedule).length,dpWithAdmission:dp.list.filter(x=>x.admission).length,rhWithAdmission:rh.list.filter(x=>x.admission).length,dpRecordsPunch:dp.list.filter(x=>x.recordsPunch===true).length,dpPunchExempt:dp.list.filter(x=>x.recordsPunch===false).length};
  const dpById=new Map(dp.list.map(x=>[x.id,x])),rhById=new Map(rh.list.map(x=>[x.id,x]));
  for(const key of new Set([...d.map.keys(),...r.map.keys()])){
    const a=d.map.get(key)||[],b=r.map.get(key)||[];
    if(a.length>1||b.length>1){out.ambiguousCpf++;continue;}
    if(!a.length){out.rhOnlyCpf++;continue;}
    if(!b.length){out.dpOnlyCpf++;continue;}
    out.matchedUniqueCpf++;
    if(a[0].name!==b[0].name)out.nameDifferences++;
    if(norm(a[0].job)!==norm(b[0].job))out.jobDifferences++;
    if(a[0].admission&&b[0].admission){out.comparableAdmissions++;if(a[0].admission!==b[0].admission)out.admissionDifferences++;}
    const dm=dpById.get(a[0].managerId)?.cpf,rm=rhById.get(b[0].managerId)?.cpf;
    if(dm&&rm&&d.map.get(dm)?.length===1&&r.map.get(rm)?.length===1){out.comparableManagers++;if(dm!==rm)out.managerDifferences++;}
  }
  return out;
}
async function dpEmployees(get) {
  const result=[];
  for(let page=0;page<maxPages;page++){
    const body=await get('employee/find-all',{page,size:pageSize});
    if(!body||!Array.isArray(body.content)||body.content.length>pageSize||typeof body.last!=='boolean'||body.number!==page||body.numberOfElements!==body.content.length) fail('INVALID_DP_PAGINATION');
    result.push(...body.content);
    if(body.last)return result;
    if(!body.content.length)fail('INCOMPLETE_DP_PAGINATION');
  }
  fail('DP_PAGE_LIMIT');
}
async function rhEmployees(get) {
  const result=[];
  for(let page=1;page<=maxPages;page++){
    const rows=await get('colaboradores',{page,page_size:pageSize,status:'todos'});
    if(!Array.isArray(rows)||rows.length>pageSize)fail('INVALID_RH_PAGINATION');
    result.push(...rows);
    if(rows.length<pageSize)return result;
  }
  fail('RH_PAGE_LIMIT');
}
export async function diagnostic(env=process.env,fetchImpl=fetch) {
  const dpToken=rawToken(env.SOLIDES_DP_TOKEN),rhToken=rawToken(env.SOLIDES_GESTAO_TOKEN);
  const company=digits(env.SOLIDES_DP_COMPANY_CNPJ),unit=name(env.SOLIDES_GESTAO_UNIT_NAME);
  if(!dpToken||!rhToken||!/^\d{14}$/.test(company)||!unit)fail('CONFIG_REQUIRED');
  const getDp=(p,q)=>request(dpBase,p,'Basic '+dpToken,q,fetchImpl);
  const getRh=(p,q)=>request(rhBase,p,'Token token='+rhToken,q,fetchImpl);
  await getDp('test',{});
  const companyId=selectCompany(await getDp('companies/cnpj',{cnpj:company}),company);
  const dp=projectDp(await dpEmployees(getDp),companyId);
  const rh=projectRh(await rhEmployees(getRh),unit);
  return {connection:'verified',company:'verified',comparison:compare(dp,rh)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{console.log(JSON.stringify(await diagnostic(),null,2));}
  catch(e){console.error(typeof e.message==='string'&&/^[A-Z_0-9]+$/.test(e.message)?e.message:'CHECK_REQUIRED');process.exitCode=1;}
}