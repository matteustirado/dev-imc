import { effectiveDuration } from './trackTiming.js';
export function cinematicSegmentsWithinTrim(segments,startSec,endSec){
  if(!Array.isArray(segments)||!Number.isFinite(startSec)||!Number.isFinite(endSec))return [];
  return segments.filter(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite)&&x[0]>startSec+5&&x[1]<endSec-5&&x[1]-x[0]>30);
}
export function classifyRemoval(track,row){
  if(track.kind!=='MUSIC'||track.status==='ARCHIVED')return null;
  const cinema=row?.cinematicChecked&&row.durationSec===track.durationSec
    ? cinematicSegmentsWithinTrim(row.cinematicSegments,track.startSec??0,track.endSec??track.durationSec):[];
  const reason=effectiveDuration(track)>600?'DURATION_OVER_600':cinema.length?'CINEMATIC_30_SECONDS':null;
  if(!reason)return null;
  return {reason,cinema,action:track._count?.queueItems||track.playCount?'ARCHIVE':'DELETE'};
}
