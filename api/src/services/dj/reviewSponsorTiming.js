import { readFileSync, appendFileSync, existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { lookupSponsorTiming } from './sponsorTiming.js';
import { extractYoutubeId } from './youtube.service.js';
 
const [input, output, limitArg] = process.argv.slice(2);
if (!input || !output) throw Error('Usage: node reviewSponsorTiming.js input.json output.jsonl [limit]');
const data = JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
if (!Array.isArray(data.tracks)) throw Error('Invalid track list');
const limit = limitArg ? Number(limitArg) : data.tracks.length;
if (!Number.isInteger(limit) || limit < 1) throw Error('Invalid limit');
const seen = new Set(existsSync(output) ? readFileSync(output,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line)).filter(row=>!['busy','unavailable'].includes(row.status)).map(row=>row.youtubeId+':'+row.durationSec) : []);
let count=0, failed=0;
for (const track of data.tracks) {
  const youtubeId = extractYoutubeId(track.youtubeUrl || track.youtubeId);
  if (!youtubeId || seen.has(youtubeId+':'+track.durationSec)) continue;
  if (count >= limit) break;
  const result = await lookupSponsorTiming(youtubeId, track.durationSec, { enabled:true });
  if (result.status === 'busy') {
    console.log('Consulta limitada. Interrompendo para retomar depois.');
    break;
  }
  const oldStart=track.startSec??0, oldEnd=track.endSec??null;
  const row = { youtubeId, title:track.title, artist:track.artist, durationSec:track.durationSec, existingStartSec:oldStart,existingEndSec:oldEnd,...result };
  if (result.status === 'suggested') row.disposition = oldStart===result.startSec&&oldEnd===result.endSec ? 'unchanged' : (oldStart!==0||oldEnd!==null ? 'review_existing' : 'candidate');
  appendFileSync(output,JSON.stringify(row)+'\n','utf8');
  count++;
  failed=result.status==='unavailable'?failed+1:0;
  if (count%25===0) console.log('Consultadas: '+count);
  if (failed>=5) { console.log('Serviço indisponível. Interrompendo.'); break; }
  await delay(1250);
}
console.log(JSON.stringify({consulted:count,output}));
