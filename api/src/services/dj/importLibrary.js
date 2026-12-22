import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { createUnitTrack, createTrackSchema } from './tracks.service.js';
import { createUnitPlaylist, createPlaylistSchema } from './playlists.service.js';
import { validateTrackTiming } from './trackTiming.js';
import { extractYoutubeId } from './youtube.service.js';
import prisma from '../../config/db.js';

const inputSchema = z.object({
  tracks: z.array(createTrackSchema).max(5000),
  playlists: z.array(z.object({name:z.string().trim().min(1).max(120), youtubeIds:z.array(z.string().regex(/^[A-Za-z0-9_-]{11}$/)).max(5000)})).max(100)
});

async function main() {
  const username = process.argv[2];
  const apply = process.argv.includes('--apply');
  if (!username) throw new Error('Informe o usuário DEV responsável pela importação.');
  const data = inputSchema.parse(JSON.parse(readFileSync(0,'utf8')));
  const actor = await prisma.user.findUnique({where:{username},select:{id:true,unitId:true,isActive:true,role:true,unit:{select:{name:true,isActive:true}}}});
  if (!actor?.isActive || !actor.unit.isActive || actor.role !== 'DEVELOPER') throw new Error('Conta DEV ativa necessária.');
  const {unitId,id:actorId} = actor;
  const byYoutube = new Map();
  for(const track of data.tracks){
    const id = extractYoutubeId(track.youtubeUrl);
    if(!id || byYoutube.has(id) || track.thumbnailUrl !== 'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg') throw new Error('ID ou miniatura inválida/repetida.');
    validateTrackTiming(track.durationSec, track.startSec??0, track.endSec??null);
    if(Array.isArray(track.allowedWeekdays) && track.allowedWeekdays.length===0) throw new Error('Faixa sem dias informados.');
    byYoutube.set(id,track);
  }
  const existing = await prisma.djTrack.findMany({where:{unitId,youtubeId:{in:[...byYoutube.keys()]}},select:{id:true,youtubeId:true,status:true}});
  const excludedByStatus = existing.filter(t=>t.status!=='ACTIVE');
  if(excludedByStatus.length) throw new Error('Conflito com faixas não ativas já cadastradas; revise antes de importar.');
  const ids = new Map(existing.map(t=>[t.youtubeId,t.id]));
  const names = new Set();
  const existingLists = await prisma.djPlaylist.findMany({where:{unitId},select:{id:true,name:true,items:{select:{trackId:true}}}});
  const toCreate = [];
  for(const p of data.playlists) {
    createPlaylistSchema.parse({name:p.name});
    const normalized=p.name.toLowerCase();
    if(names.has(normalized)) throw new Error('Nome de playlist duplicado.');
    names.add(normalized);
    if(new Set(p.youtubeIds).size!==p.youtubeIds.length || p.youtubeIds.some(id=>!byYoutube.has(id))) throw new Error('Vínculos repetidos ou inválidos em '+p.name);
    const matched = existingLists.filter(x=>x.name.trim().toLowerCase()===normalized);
    if(matched.length>1) throw new Error('Mais de uma playlist existente com mesmo nome.');
    if(matched.length) {
      const expected = p.youtubeIds.map(id=>ids.get(id));
      if(expected.some(id=>!id)||matched[0].items.length!==expected.length||matched[0].items.some(i=>!expected.includes(i.trackId))) throw new Error('Playlist existente precisa de revisão: '+p.name);
    } else toCreate.push(p);
  }
  console.log(JSON.stringify({mode:apply?'apply':'dry-run',unit:actor.unit.name,tracks:data.tracks.length,existingTracks:ids.size,newTracks:data.tracks.length-ids.size,playlists:data.playlists.length,newPlaylists:toCreate.length,uniqueLinks:data.playlists.reduce((n,p)=>n+p.youtubeIds.length,0)}));
  if(!apply) return;
  let count=0;
  for(const [youtubeId,payload] of byYoutube){
    if(ids.has(youtubeId)) continue;
    const result=await createUnitTrack({unitId,actorId,payload});
    ids.set(youtubeId,result.id);
    if(++count%100===0) console.log('Faixas criadas: '+count);
  }
  for(const p of toCreate) await createUnitPlaylist({unitId,actorId,payload:{name:p.name,shuffle:true,trackIds:p.youtubeIds.map(id=>ids.get(id))}});
  console.log(JSON.stringify({completed:true,importedTracks:count,importedPlaylists:toCreate.length,verifiedTrackCount:ids.size}));
}
try { await main(); } catch(error) { console.error(error?.message||'Erro de importação'); process.exitCode=1; } finally { await prisma.$disconnect(); }
