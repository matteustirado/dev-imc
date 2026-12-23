import { readFileSync } from 'node:fs';
import prisma from '../../config/db.js';
import { deleteUnitTrack, updateUnitTrack } from './tracks.service.js';
import { classifyRemoval } from './pruneRules.js';

async function main(){
  const username=process.argv[2], apply=process.argv.includes('--apply');
  if(!username) throw Error('Conta DEV obrigatória.');
  const input=readFileSync(0,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
  const rows=new Map();
  for(const row of input){
    if(row.cinematicChecked && !['busy','unavailable'].includes(row.status) && /^[A-Za-z0-9_-]{11}$/.test(row.youtubeId)) rows.set(row.youtubeId,row);
  }
  const actor=await prisma.user.findUnique({where:{username},select:{id:true,unitId:true,isActive:true,role:true,unit:{select:{name:true,isActive:true}}}});
  if(!actor?.isActive||!actor.unit.isActive||actor.role!=='DEVELOPER') throw Error('Conta DEV ativa necessária.');
  const {unitId,id:actorId}=actor;
  const playback=await prisma.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true,currentTrackId:true,nextTrackId:true}});
  if(apply && playback?.isPlaying) throw Error('Pare a reprodução antes de retirar faixas.');
  const tracks=await prisma.djTrack.findMany({where:{unitId,kind:'MUSIC',status:{not:'ARCHIVED'}},include:{playlistItems:true,_count:{select:{queueItems:true}}}});
  const candidates=[];
  for(const track of tracks){
    const row=rows.get(track.youtubeId);
    const removal=classifyRemoval(track,row);
    if(removal)candidates.push({track,...removal});
  }
  console.log(JSON.stringify({mode:apply?'apply':'dry-run',unit:actor.unit.name,reviewed:rows.size,candidates}));
  if(!apply)return;
  let archived=0,deleted=0,skipped=0;
  for(const candidate of candidates){
    const {track,action,reason}=candidate;
    const [live,state]=await Promise.all([prisma.djTrack.findUnique({where:{id:track.id},select:{unitId:true,durationSec:true,startSec:true,endSec:true,status:true,kind:true,_count:{select:{queueItems:true}}}}),prisma.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true,currentTrackId:true,nextTrackId:true}})]);
    if(state?.isPlaying) throw Error('Reprodução reiniciada durante a limpeza; restantes preservadas.');
    if(!live || live.unitId!==unitId || live.kind!=='MUSIC'||live.status!==track.status||live.durationSec!==track.durationSec||live.startSec!==track.startSec||live.endSec!==track.endSec){skipped++;continue;}
    if(action==='ARCHIVE'||live._count.queueItems){
      await updateUnitTrack({unitId,actorId,trackId:track.id,payload:{status:'ARCHIVED'}});
      archived++;
    }else{
      await deleteUnitTrack({unitId,actorId,trackId:track.id});
      deleted++;
    }
    console.log(JSON.stringify({trackId:track.id,title:track.title,reason,action:action==='ARCHIVE'||live._count.queueItems?'ARCHIVED':'DELETED'}));
  }
  console.log(JSON.stringify({complete:true,deleted,archived,skipped}));
}
try{await main();}catch(error){console.error(error?.message||'Erro ao retirar faixas.');process.exitCode=1;}finally{await prisma.$disconnect();}
