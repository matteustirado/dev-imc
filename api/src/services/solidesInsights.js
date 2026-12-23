const normalize = value => typeof value === 'string' ? value.normalize('NFC').trim().toLocaleLowerCase('pt-BR') : '';
const text = value => typeof value === 'string' ? value.trim().slice(0, 160) || null : null;
const id = value => /^[1-9]\d{0,17}$/.test(String(value ?? '')) ? String(value) : null;

function dateOnly(value) {
  if(typeof value !== 'string') return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(value);
  const v = br ? [br[3],br[2],br[1]] : iso ? [iso[1],iso[2],iso[3]] : null;
  if(!v) return null;
  const result = v.join('-');
  const d = new Date(result+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===result ? result : null;
}

export function projectGestaoInsights(raw, unitName, today) {
  const unit=normalize(unitName);
  if(!unit || !dateOnly(today) || !Array.isArray(raw)) throw Error('INVALID_INSIGHTS');
  const seen=new Set();
  const rows=[];
  for (const row of raw) {
    const externalId=id(row?.id);
    if(!externalId || seen.has(externalId)) throw Error('INVALID_INSIGHTS');
    seen.add(externalId);
    if(normalize(row.unity?.name)!==unit) continue;
    if(!text(row.name)||typeof row.active!=='boolean') throw Error('INVALID_INSIGHTS');
    rows.push({externalId,name:text(row.name),active:row.active,position:text(row.position?.name),
      department:text(row.departament?.name),manager:text(row.senior?.name),managerId:id(row.senior?.id),
      admission:dateOnly(row.dateAdmission),dismissal:dateOnly(row.dateDismissal),birthday:dateOnly(row.birthDate)?.slice(5)||null});
  }
  const active=rows.filter(x=>x.active);
  const activeIds=new Set(active.map(x=>x.externalId));
  const organization=active.map(({externalId,name,position,department,managerId,manager})=>({
    externalId,name,position,department,manager:managerId!==externalId&&activeIds.has(managerId)?manager:null,managerId:managerId!==externalId&&activeIds.has(managerId)?managerId:null
  }));
  const groupBy=key=>Object.entries(active.reduce((acc,row)=>{const label=row[key]||'Não informado';acc[label]=(acc[label]||0)+1;return acc;},Object.create(null))).map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'pt-BR'));
  const departures=rows.filter(x=>!x.active&&x.dismissal).map(({externalId,name,department,position,dismissal})=>({externalId,name,department,position,dismissal})).sort((a,b)=>b.dismissal.localeCompare(a.dismissal));
  const birthdays=active.filter(x=>x.birthday).map(({externalId,name,department,birthday})=>({externalId,name,department,birthday})).sort((a,b)=>a.birthday.localeCompare(b.birthday)||a.name.localeCompare(b.name,'pt-BR'));
  const missingAdmission=rows.filter(x=>!x.admission).length;
  const missingDismissal=rows.filter(x=>!x.active&&!x.dismissal).length;
  const monthEnd=today.slice(0,7);
  const months=Array.from({length:12},(_,i)=>{
    const [y,m]=monthEnd.split('-').map(Number);
    const start=new Date(Date.UTC(y,m-1-11+i,1)).toISOString().slice(0,10);
    const next=new Date(Date.UTC(y,m-11+i,1)).toISOString().slice(0,10);

    const admissions=rows.filter(r=>r.admission&&r.admission>=start&&r.admission<=today&&r.admission<next).length;
    const dismissals=departures.filter(r=>r.dismissal>=start&&r.dismissal<=today&&r.dismissal<next).length;
    const isComplete=!missingAdmission&&!missingDismissal&&rows.every(r=>!r.active||!r.dismissal);
    const atStart=rows.filter(r=>r.admission&&r.admission<start&&(!r.dismissal||r.dismissal>=start)).length;
    const atEnd=rows.filter(r=>r.admission&&r.admission<next&&r.admission<=today&&(!r.dismissal||r.dismissal>=next||r.dismissal>today)).length;
    const mean=(atStart+atEnd)/2;
    return {month:start.slice(0,7),admissions,dismissals,coverage:isComplete,rate:isComplete&&mean>0?Math.round((admissions+dismissals)/2/mean*1000)/10:null};
  });
  return {checkedAt:new Date().toISOString(),unit:unitName,people:{active:active.length,inactive:rows.length-active.length,departments:groupBy('department'),positions:groupBy('position')},
    organization,birthdays,departures,coverage:{missingBirthdays:active.length-birthdays.length,missingAdmission,missingDismissal,managerLinks:organization.filter(r=>r.managerId).length},turnover:months};
}