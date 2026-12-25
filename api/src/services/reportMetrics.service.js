const METRICS = new Set(['SITE_PAGE_VIEW','JUKEBOX_REFUSED','HEALTH_SAMPLE']);
const PAGES = new Set(['home','news','post']);
const REFUSALS = new Set(['400','403','404','409','429']);
export function metricDimension(kind,value){
 if(!METRICS.has(kind))return null;
 if(kind==='SITE_PAGE_VIEW')return PAGES.has(value)?value:null;
 if(kind==='JUKEBOX_REFUSED')return REFUSALS.has(value)?value:null;
 return kind==='HEALTH_SAMPLE'&&value==='ready'?'ready':null;
}
export function metricBucket(kind,now=new Date()){
 const ms=kind==='HEALTH_SAMPLE'?600000:3600000;
 return new Date(Math.floor(+now/ms)*ms);
}
export async function recordReportMetric(db,{unitId,kind,dimension,now=new Date()}){
 if(!unitId||!metricDimension(kind,dimension))return false;
 const bucketAt=metricBucket(kind,now), key={unitId,kind,dimension,bucketAt};
 const where={unitId_kind_dimension_bucketAt:key};
 for(let attempt=0;attempt<2;attempt++){
  try{await db.reportMetricBucket.upsert({where,create:{...key,count:1},update:{count:kind==='HEALTH_SAMPLE'?1:{increment:1}}});return true}
  catch(e){if(e?.code!=='P2002'||attempt===1)return false}
 }
 return false;
}
export async function recordHealthyUnits(db,now=new Date()){
 // A sample only demonstrates the database and this API process were responsive at this time.
 try{await db.$queryRaw`SELECT 1`;
 const units=await db.unit.findMany({where:{isActive:true},select:{id:true}});
 await Promise.all(units.map(u=>recordReportMetric(db,{unitId:u.id,kind:'HEALTH_SAMPLE',dimension:'ready',now})));
 }catch{/* Missing sample is unknown, never assumed unavailable. */}
}
export function startReportHealthSampler(db,{intervalMs=600000,now=()=>new Date()}={}){
 let busy=false;const tick=async()=>{if(busy)return;busy=true;try{await recordHealthyUnits(db,now())}finally{busy=false}};
 void tick();const timer=setInterval(()=>void tick(),intervalMs);timer.unref?.();return ()=>clearInterval(timer);
}
export function validPageView(body,origin,fetchSite,siteUrl){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!metricDimension('SITE_PAGE_VIEW',body.page))return false;
 if(fetchSite&&fetchSite!=='same-origin')return false;
 try{return Boolean(origin)&&new URL(origin).origin===new URL(siteUrl).origin}catch{return false}
}