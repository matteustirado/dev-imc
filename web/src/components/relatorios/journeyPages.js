
export function combineJourneyPages(pages){
 if(!pages.length)return null;
 const first=pages[0],rows=pages.flatMap(p=>p.rows),total=first.pagination?.total??rows.length;
 if(rows.length!==total)throw new Error('A lista oficial mudou durante a consulta. Gere novamente.');
 const missing=rows.filter(r=>r.c5!=='available').length;
 return {...first,rows,status:missing?'partial':'available',summary:[
 {label:'Vínculos consultados',value:String(rows.length)},
 {label:'Saldo disponível',value:String(rows.length-missing)},
 {label:'Sem saldo informado',value:String(missing)}
 ],pagination:null};
}