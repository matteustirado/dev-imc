const externalId=value=>(typeof value==='number'&&Number.isSafeInteger(value)||typeof value==='string')&&/^[1-9]\d{0,17}$/.test(String(value))?String(value):null;
const tidy=value=>typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/g,' ').slice(0,160):'';
const norm=value=>tidy(value).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function validCpf(value){
 const cpf=typeof value==='string'?value.replace(/[.\-\s]/g,''):'';
 if(!/^\d{11}$/.test(cpf)||/^(\d)\1+$/.test(cpf))return null;
 for(let n=9;n<11;n++){
  const sum=[...cpf.slice(0,n)].reduce((acc,d,i)=>acc+Number(d)*(n+1-i),0),check=(sum*10)%11;
  if((check===10?0:check)!==Number(cpf[n]))return null;
 }
 return cpf;
}
function group(rows){
 const groups=new Map(),seen=new Set();let missing=0;
 for(const row of rows){
  const id=externalId(row?.id);
  if(!id||seen.has(id))throw Error('INVALID_IDENTITY_SNAPSHOT');
  seen.add(id);
  const cpf=validCpf(row.cpf);
  if(!cpf){missing++;continue}
  const bucket=groups.get(cpf)||[];
  bucket.push({id,name:tidy(row.name)});groups.set(cpf,bucket);
 }
 return {groups,missing};
}
export function matchOfficialIdentities(dp,rh){
 const a=group(dp),b=group(rh),pairs=[];
 const summary={dpActive:dp.length,rhActive:rh.length,dpMissingIdentifier:a.missing,rhMissingIdentifier:b.missing,ambiguous:0,dpOnly:0,rhOnly:0,nameReview:0,matched:0};
 for(const key of new Set([...a.groups.keys(),...b.groups.keys()])){
  const x=a.groups.get(key)||[],y=b.groups.get(key)||[];
  if(x.length>1||y.length>1){summary.ambiguous++;continue;}
  if(!x.length){summary.rhOnly++;continue;}
  if(!y.length){summary.dpOnly++;continue;}
  if(!x[0].name||!y[0].name||norm(x[0].name)!==norm(y[0].name)){summary.nameReview++;continue;}
  pairs.push({dpExternalId:x[0].id,gestaoExternalId:y[0].id,name:x[0].name});
  summary.matched++;
 }
 return {pairs,summary};
}
const eligibleRoles=new Set(['NONE','CONSUMPTION','ATTENDANT','BARMAN','RECEPTION','SUPERVISOR','MARKETING','PROCUREMENT','DJ','ADMIN']);
export const eligibleDpTarget=(user,unitId)=>Boolean(user?.id&&user.unitId===unitId&&user.isActive===true&&eligibleRoles.has(user.role));
export function projectLinkCandidates({pairs,rhLinks,existing,gestaoBinding,dpBinding,unitId}){
 const rhMap=new Map(),users=new Set(),byUser=new Map(),byDp=new Map();
 for(const link of rhLinks){
  if(rhMap.has(link.gestaoExternalId)||users.has(link.userId))throw Error('AMBIGUOUS_LOCAL_LINK');
  rhMap.set(link.gestaoExternalId,link);users.add(link.userId);
 }
 for(const link of existing){
  if(byUser.has(link.userId)||byDp.has(link.dpExternalId))throw Error('AMBIGUOUS_LOCAL_LINK');
  byUser.set(link.userId,link);byDp.set(link.dpExternalId,link);
 }
 const candidates=[],summary={unlinked:0,ineligible:0,conflicts:0,alreadyLinked:0,ready:0};
 for(const pair of pairs){
  const link=rhMap.get(pair.gestaoExternalId);
  if(!link){summary.unlinked++;continue;}
  if(link.providerBinding!==gestaoBinding||!eligibleDpTarget(link.user,unitId)||link.user.id!==link.userId){summary.ineligible++;continue;}
  const a=byUser.get(link.userId),b=byDp.get(pair.dpExternalId);
  if(a||b){
   if(a&&b&&a.userId===b.userId&&a.dpExternalId===pair.dpExternalId&&a.providerBinding===dpBinding)summary.alreadyLinked++;
   else summary.conflicts++;
   continue;
  }
  candidates.push({...pair,userId:link.userId,localName:tidy(link.user.name)||pair.name});summary.ready++;
 }
 candidates.sort((a,b)=>a.userId.localeCompare(b.userId));
 return {candidates,summary};
}
