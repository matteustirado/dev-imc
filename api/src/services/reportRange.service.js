const DEFAULT_TZ='America/Sao_Paulo';
const MAX_DAYS=366;
const validKey=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export const SNAPSHOT_REPORTS=new Set(['fin_open','port_audience','port_resources','est_position','est_count','est_validity','rh_links']);
export function zoneOrDefault(value){try{new Intl.DateTimeFormat('en-US',{timeZone:value||DEFAULT_TZ});return value||DEFAULT_TZ}catch{return DEFAULT_TZ}}
function parts(value,tz){return Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(value).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));}
export function dayKey(value,tz){const p=parts(value,tz);return p.year+'-'+p.month+'-'+p.day}
export function localHour(value,tz){return Number(parts(value,tz).hour)}
function shift(value,n){const d=new Date(value+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function midnight(key,tz){const desired=Date.parse(key+'T00:00:00Z');let t=desired;for(let i=0;i<3;i++){const p=parts(new Date(t),tz);const wall=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);t+=desired-wall}return new Date(t)}
export function resolveReportRange({reportId,period='7d',start,end,timeZone,now=new Date()}){
 const tz=zoneOrDefault(timeZone),today=dayKey(now,tz),snapshot=SNAPSHOT_REPORTS.has(reportId);
 if(!['today','7d','30d','custom','all_time'].includes(period)||period==='all_time'&&!snapshot)throw new Error('INVALID_REPORT_PERIOD');
 let from=today,to=today;
 if(!snapshot){
   if(period==='custom'){if(!validKey(start)||!validKey(end)||start>end||(Date.parse(end)-Date.parse(start))/86400000>=MAX_DAYS)throw new Error('INVALID_REPORT_PERIOD');from=start;to=end}
   else from=shift(today,period==='30d'?-29:period==='7d'?-6:0);
 }
 const startAt=midnight(from,tz),endAt=new Date(+midnight(shift(to,1),tz)-1);
 return {start:startAt,end:endAt,startDateOnly:new Date(from+'T00:00:00Z'),endDateOnly:new Date(to+'T23:59:59.999Z'),startKey:from,endKey:to,timeZone:tz,periodLabel:snapshot?'Posição em '+now.toLocaleString('pt-BR',{timeZone:tz}):from.split('-').reverse().join('/')+' até '+to.split('-').reverse().join('/')};
}