import { createHash } from 'node:crypto';

const allowedCategories = new Set(['music_offtopic', 'intro', 'outro']);
const cache = new Map();
let nextRequestAt = 0;
let pending = false;

export function inferSponsorTiming(segments, durationSec) {
  if (!Number.isInteger(durationSec) || durationSec < 1 || !Array.isArray(segments)) return { status: 'none' };
  const ranges = segments.slice(0, 100).flatMap(item => {
    if (!allowedCategories.has(item?.category) || (item.actionType && item.actionType !== 'skip')) return [];
    if (!Number.isFinite(item.videoDuration) || Math.abs(item.videoDuration - durationSec) > 2) return [];
    const [a, b] = Array.isArray(item.segment) ? item.segment : [];
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= a || b > durationSec + 2) return [];
    return [[Math.min(a, durationSec), Math.min(b, durationSec)]];
  }).sort((a,b) => a[0]-b[0]);
  const merged = [];
  for (const range of ranges) {
    const prev = merged.at(-1);
    if (prev && range[0] <= prev[1]) prev[1] = Math.max(prev[1], range[1]);
    else merged.push([...range]);
  }
  const first = merged[0], last = merged.at(-1);
  const startSec = first && first[0] <= 0.25 ? Math.floor(first[1]) : 0;
  const candidateEnd = last && last[1] >= durationSec - 1 ? Math.ceil(last[0]) : durationSec;
  const endSec = candidateEnd < durationSec ? candidateEnd : null;
  if ((endSec ?? durationSec) - startSec < Math.min(durationSec, Math.max(30, durationSec * 0.5))) return { status: 'review' };
  if (!startSec && endSec === null) return { status: 'none' };
  return { status: 'suggested', startSec, endSec, source: 'SponsorBlock' };
}

export function findCinematicSegments(segments, durationSec) {
  if (!Array.isArray(segments) || !Number.isInteger(durationSec) || durationSec < 1) return [];
  const ranges=segments.slice(0,100).flatMap(item=>{
    if(item?.category!=='music_offtopic'||(item.actionType&&item.actionType!=='skip')) return [];
    if(!Number.isFinite(item.videoDuration)||Math.abs(item.videoDuration-durationSec)>2) return [];
    const [a,b]=Array.isArray(item.segment)?item.segment:[];
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a||b>durationSec+2) return [];
    return [[a,Math.min(b,durationSec)]];
  }).sort((a,b)=>a[0]-b[0]);
  const merged=[];
  for(const range of ranges){
    const prev=merged.at(-1);
    if(prev&&range[0]<=prev[1])prev[1]=Math.max(prev[1],range[1]);
    else merged.push([...range]);
  }
  return merged.filter(([a,b])=>a>5 && b<durationSec-5 && b-a>30);
}
export async function lookupSponsorTiming(youtubeId, durationSec, { fetchImpl = fetch, enabled = process.env.DJ_SPONSORBLOCK_ENABLED === 'true' } = {}) {
  if (!enabled) return { status: 'disabled' };
  if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId) || !Number.isInteger(durationSec) || durationSec < 1) return { status: 'none' };
  const key = youtubeId + ':' + durationSec;
  const prior = cache.get(key);
  if (prior && prior.expires > Date.now()) return prior.result;
  if (pending || Date.now() < nextRequestAt) return { status: 'busy' };
  pending = true;
  nextRequestAt = Date.now() + 1000;
  try {
    const prefix = createHash('sha256').update(youtubeId).digest('hex').slice(0, 4);
    const url = new URL('https://sponsor.ajay.app/api/skipSegments/' + prefix);
    url.searchParams.set('categories', JSON.stringify([...allowedCategories]));
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(4500), redirect: 'error', headers: { 'Accept': 'application/json', 'User-Agent': 'Vortice-DJ-Timing/1.0' } });
    if (response.status === 429) {
      const header = response.headers.get('retry-after');
      const seconds = Number(header);
      const until = header && Number.isFinite(seconds) ? Date.now() + seconds*1000 : Date.parse(header || '');
      nextRequestAt = Math.max(Date.now()+60000, Number.isFinite(until) ? until : 0);
      return { status: 'busy' };
    }
    if (!response.ok && response.status !== 404) return { status: 'unavailable' };
    let result = { status: 'none' };
    if (response.ok) {
      const rows = await response.json();
      if (!Array.isArray(rows)) return { status: 'unavailable' };
      const entry = rows.find(row => row?.videoID === youtubeId);
      if (entry) {
        result = inferSponsorTiming(entry.segments, durationSec);
        const cinematicSegments=findCinematicSegments(entry.segments,durationSec);
        if(cinematicSegments.length) result={...result,cinematicSegments};
      }
    }
    if (cache.size >= 1000) cache.delete(cache.keys().next().value);
    cache.set(key, { result, expires: Date.now()+86400000 });
    return result;
  } catch {
    return { status: 'unavailable' };
  } finally {
    pending = false;
  }
}
