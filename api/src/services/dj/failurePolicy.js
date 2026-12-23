export function isPermanentClipFailure(code,message){
  const normalized=String(code??'').toUpperCase();
  if(['100','VIDEO_REMOVED','VIDEO_PRIVATE','VIDEO_DELETED','VIDEO_NOT_FOUND'].includes(normalized))return true;
  if(!['UNPLAYABLE','PLAYER_ERROR','ERROR'].includes(normalized))return false;
  return /video (?:has been |was )?(?:removed|deleted)|(?:this video is private)|v[ií]deo (?:foi |est[aá] )?(?:removido|exclu[ií]do|privado)/i.test(String(message??''));
}
export function matchesDisplayFailure(state,{trackId,isPreload=false,startedAt=null}){
  if(!trackId||!state)return false;
  if(isPreload)return Boolean(state.isPlaying&&state.nextTrackId===trackId&&state.currentTrackId!==trackId);
  return Boolean(state.isPlaying&&state.currentTrackId===trackId&&(!startedAt||(state.startedAt&&new Date(state.startedAt).getTime()===new Date(startedAt).getTime())));
}

export function resumeOffsetSeconds(track,sample,startedAt){
  if(!track||!sample||sample.trackId!==track.id||!startedAt||new Date(sample.startedAt).getTime()!==new Date(startedAt).getTime())return 0;
  const start=track.startSec??0;
  const duration=Math.max(0,Math.min(track.endSec??track.durationSec,sample.duration??track.durationSec)-start);
  if(!Number.isFinite(sample.currentTime)||duration<=0)return 0;
  return Math.max(0,Math.min(duration-.5,sample.currentTime-start));
}