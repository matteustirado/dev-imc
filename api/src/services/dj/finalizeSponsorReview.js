import { readFileSync, writeFileSync } from 'node:fs';
import { extractYoutubeId } from './youtube.service.js';
import { cinematicSegmentsWithinTrim } from './pruneRules.js';

const [input,report,outputPrefix]=process.argv.slice(2);
if(!input||!report||!outputPrefix)throw Error('Usage: node finalizeSponsorReview.js input.json report.jsonl output-prefix');
const source=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,'')).tracks;
const latest=new Map();
for(const line of readFileSync(report,'utf8').split(/\r?\n/).filter(Boolean)){
  const row=JSON.parse(line);
  if(row.cinematicChecked&&!['busy','unavailable'].includes(row.status))latest.set(row.youtubeId,row);
}
const rows=source.map(track=>{
  const id=extractYoutubeId(track.youtubeUrl||track.youtubeId),row=latest.get(id);
  if(!row||row.durationSec!==track.durationSec)throw Error('Revisão ainda incompleta: '+id);
  return row;
});
const csvCell=value=>{
  let safe=String(value??'');
  if(/^[\s]*[=+@-]/.test(safe))safe="'"+safe;
  return '"'+safe.replaceAll('"','""')+'"';
};
const csv=(head,items)=>'\uFEFF'+[head,...items].map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
const missing=[],removal=[],summary={total:rows.length,suggested:0,changed:0,unchanged:0,withoutSuggestion:0,cinematic:0,long:0,removeUnique:0};
for(const row of rows){
  const suggested=row.status==='suggested';
  const start=suggested?row.startSec:row.existingStartSec;
  const end=(suggested?row.endSec:row.existingEndSec)??row.durationSec;
  const long=end-start>600;
  const cinema=cinematicSegmentsWithinTrim(row.cinematicSegments,start,end);
  if(suggested){summary.suggested++;if(row.disposition==='unchanged')summary.unchanged++;else summary.changed++;}
  else {summary.withoutSuggestion++;missing.push([row.title,row.artist,'https://www.youtube.com/watch?v='+row.youtubeId,row.status==='review'?'Marcação inconclusiva':'Sem corte indicado',row.existingStartSec,row.existingEndSec??row.durationSec]);}
  if(long)summary.long++;
  if(cinema.length)summary.cinematic++;
  if(long||cinema.length){summary.removeUnique++;removal.push([row.title,row.artist,row.youtubeId,end-start,[long?'Mais de 10 minutos':'',cinema.length?'Cena sem música >30s':''].filter(Boolean).join(' e '),cinema.map(([a,b])=>a.toFixed(1)+'–'+b.toFixed(1)).join(', ')]);}
}
writeFileSync(outputPrefix+'-final.jsonl',rows.map(row=>JSON.stringify(row)).join('\n')+'\n','utf8');
writeFileSync(outputPrefix+'-sem-sugestao.csv',csv(['Música','Artista','YouTube','Resultado','Início mantido (s)','Fim mantido (s)'],missing),'utf8');
writeFileSync(outputPrefix+'-retirar.csv',csv(['Música','Artista','ID do vídeo','Duração efetiva (s)','Motivo','Cenas (início-fim em s)'],removal),'utf8');
writeFileSync(outputPrefix+'-resumo.json',JSON.stringify(summary,null,2),'utf8');
console.log(JSON.stringify(summary));
