import test from 'node:test';
import assert from 'node:assert/strict';
import { inferSponsorTiming, lookupSponsorTiming, findCinematicSegments } from './sponsorTiming.js';

const segment = (a,b,category='music_offtopic', videoDuration=240) => ({segment:[a,b],category,videoDuration,actionType:'skip'});
test('suggests only peripheral cuts and rounds conservatively', () => {
  assert.deepEqual(inferSponsorTiming([segment(0,19.8),segment(100,113),segment(230.2,240,'outro')],240),{status:'suggested',startSec:19,endSec:231,source:'SponsorBlock'});
});
test('rejects invalid, stale, interior and unrelated segments', () => {
  assert.deepEqual(inferSponsorTiming([segment(0,12,'sponsor'),segment(0,42,'intro',260),segment(20,35),segment(-1,7),segment(220,500)],240),{status:'none'});
});
test('does not cut most of a track', () => {
  assert.deepEqual(inferSponsorTiming([segment(0,215)],240),{status:'review'});
});
test('combines touching boundary segments', () => {
  assert.equal(inferSponsorTiming([segment(0,4),segment(4,19)],240).startSec,19);
});
test('disabled integration never calls external service', async () => {
  assert.deepEqual(await lookupSponsorTiming('dQw4w9WgXcQ',240,{enabled:false,fetchImpl:()=>{throw Error('unexpected')}}),{status:'disabled'});
});
test('looks up exact ID rather than other videos in hash prefix; caches result', async () => {
  let calls=0;
  const options={enabled:true,fetchImpl:async url=>{
    calls++;
    assert.match(url.pathname,/^\/api\/skipSegments\/[a-f0-9]{4}$/);
    return {ok:true,json:async()=>[{videoID:'aaaaaaaaaaa',segments:[segment(0,99)]},{videoID:'dQw4w9WgXcQ',segments:[segment(0,12)]}]};
  }};
  assert.equal((await lookupSponsorTiming('dQw4w9WgXcQ',240,options)).startSec,12);
  assert.equal((await lookupSponsorTiming('dQw4w9WgXcQ',240,options)).startSec,12);
  assert.equal(calls,1);
});

test('indicates only sustained music-offtopic segments in the middle', () => {
  assert.deepEqual(findCinematicSegments([segment(0,45),segment(60,80),segment(80,93),segment(130,159),segment(180,230,'outro'),segment(190,240)],240),[[60,93]]);
});
test('ignores stale and unknown nonmusic labels', () => {
  assert.deepEqual(findCinematicSegments([segment(40,80,'music_offtopic',260),segment(60,100,'intro'),segment(60,100,'sponsor')],240),[]);
});