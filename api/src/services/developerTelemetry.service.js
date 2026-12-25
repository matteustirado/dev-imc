// Bounded in-process telemetry: no URL, headers, payload, identity or remote address.
const WINDOW_MS=15*60*1000;
const MAX_UNITS=64;
const MAX_SAMPLES=1200;
const VALID_UNIT=/^[A-Za-z0-9_-]{1,80}$/;
export function createDeveloperTelemetry({now=Date.now,maxUnits=MAX_UNITS,maxSamples=MAX_SAMPLES,windowMs=WINDOW_MS}={}){
 const units=new Map();
 function prune(samples,time){while(samples.length&&time-samples[0].at>windowMs)samples.shift();return samples}
 function record(unitId,duration,status){
  if(typeof unitId!=='string'||!VALID_UNIT.test(unitId)||!Number.isFinite(duration)||duration<0||!Number.isInteger(status)||status<100||status>599)return;
  const time=now();let samples=units.get(unitId);
  if(!samples){if(units.size>=maxUnits)units.delete(units.keys().next().value);samples=[];}else units.delete(unitId);
  units.set(unitId,samples);prune(samples,time);samples.push({at:time,ms:Math.min(600_000,Math.round(duration)),failed:status>=500});
  if(samples.length>maxSamples)samples.splice(0,samples.length-maxSamples);
 }
 function snapshot(unitId){
  const samples=prune(units.get(unitId)||[],now()), sorted=samples.map(x=>x.ms).sort((a,b)=>a-b);
  const percentile=p=>sorted.length?sorted[Math.max(0,Math.ceil(p*sorted.length)-1)]:null;
  return {count:samples.length,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),errors:samples.filter(x=>x.failed).length,windowSeconds:windowMs/1000,maxSamples,source:'authenticated-unit-request-sample'};
 }
 function middleware(req,res,next){const started=performance.now();res.once('finish',()=>{if(req.user?.unitId)record(req.user.unitId,performance.now()-started,res.statusCode)});next()}
 return {record,snapshot,middleware};
}
export const developerTelemetry=createDeveloperTelemetry();
