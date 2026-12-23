import { readFileSync } from 'node:fs';
import prisma from '../../config/db.js';
import { validateTrackTiming } from './trackTiming.js';

async function main() {
  const username = process.argv[2];
  const apply = process.argv.includes('--apply');
  const verify = process.argv.includes('--verify');
  if (!username) throw Error('Informe o usuário DEV.');
  const rows = readFileSync(0,'utf8').split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line));
  if (rows.length > 5000) throw Error('Relatório muito grande.');
  const actor = await prisma.user.findUnique({where:{username},select:{id:true,unitId:true,isActive:true,role:true,unit:{select:{isActive:true,name:true}}}});
  if (!actor?.isActive || !actor.unit.isActive || actor.role !== 'DEVELOPER') throw Error('Conta DEV ativa necessária.');
  const {unitId,id:actorId} = actor;
  const results = {eligible:0,applied:0,alreadyCorrect:0,skipped:0,conflicts:[]};
  const latest = new Map();
  for(const row of rows) if(!['busy','unavailable'].includes(row.status)) latest.set(row.youtubeId,row);
  const unique = new Map();
  for (const row of latest.values()) {
    if (row.status!=='suggested' || row.source!=='SponsorBlock') continue;
    if (!/^[A-Za-z0-9_-]{11}$/.test(row.youtubeId)) throw Error('ID inválido.');
    validateTrackTiming(row.durationSec,row.startSec,row.endSec);
    if (unique.has(row.youtubeId)) throw Error('Sugestão duplicada.');
    unique.set(row.youtubeId,row);
  }
  if (apply) {
    const state = await prisma.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true}});
    if (state?.isPlaying) throw Error('Aguarde o Telão ficar fora de reprodução para atualizar o acervo.');
  }
  for (const row of unique.values()) {
    validateTrackTiming(row.durationSec,row.existingStartSec,row.existingEndSec);
    const track = await prisma.djTrack.findUnique({where:{unitId_youtubeId:{unitId,youtubeId:row.youtubeId}},select:{id:true,durationSec:true,startSec:true,endSec:true,status:true,kind:true}});
    if (!track || track.kind!=='MUSIC' || track.status!=='ACTIVE' || track.durationSec!==row.durationSec) {
      results.skipped++;results.conflicts.push({youtubeId:row.youtubeId,reason:'missing_or_ineligible'});continue;
    }
    if(track.startSec===row.startSec&&track.endSec===row.endSec){results.alreadyCorrect++;continue;}
    if(verify||track.startSec!==row.existingStartSec||track.endSec!==row.existingEndSec){
      results.skipped++;results.conflicts.push({youtubeId:row.youtubeId,reason:verify?'not_applied':'timing_changed',actualStart:track.startSec,actualEnd:track.endSec});continue;
    }
    results.eligible++;
    if (!apply) continue;
    const updated = await prisma.$transaction(async tx=>{
      const playback=await tx.djPlaybackState.findUnique({where:{unitId},select:{isPlaying:true}});
      if(playback?.isPlaying) return false;
      const changed=await tx.djTrack.updateMany({where:{id:track.id,unitId,startSec:row.existingStartSec,endSec:row.existingEndSec,durationSec:row.durationSec,kind:'MUSIC',status:'ACTIVE'},data:{startSec:row.startSec,endSec:row.endSec}});
      if(changed.count!==1) return false;
      await tx.auditEvent.create({data:{unitId,actorId,action:'DJ_TRACK_TIMING_UPDATED',entityType:'DjTrack',entityId:track.id,details:{source:'SponsorBlock',previousStartSec:track.startSec,previousEndSec:track.endSec,startSec:row.startSec,endSec:row.endSec}}});
      return true;
    });
    if(updated) results.applied++;
    else {results.skipped++;results.conflicts.push({youtubeId:row.youtubeId,reason:"concurrent_change"});}
  }
  console.log(JSON.stringify({mode:verify?'verify':apply?'apply':'dry-run',unit:actor.unit.name,...results}));
  if(verify&&results.conflicts.length)process.exitCode=2;
}
try {await main();} catch(error){console.error(error?.message||'Falha na revisão de tempos.');process.exitCode=1;} finally {await prisma.$disconnect();}
