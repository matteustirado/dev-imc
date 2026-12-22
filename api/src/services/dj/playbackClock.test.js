import test from 'node:test';
import assert from 'node:assert/strict';
import { recordPlaybackSample, getPlaybackTimeline, getWatchdogDeadline } from './playbackClock.js';
const startedAt = new Date(0).toISOString();
const track = {id:'t',durationSec:153,startSec:5,endSec:null};
const sample = recordPlaybackSample(null,{trackId:'t',startedAt,currentTime:135,duration:158,paused:false},140000);
test('actual duration and recorte govern elapsed; load delay is not playback',()=> {
  assert.deepEqual(getPlaybackTimeline(track,startedAt,sample,140000),{durationSec:153,elapsedSec:130,paused:false,matched:true});
  assert.equal(getPlaybackTimeline({...track,endSec:148},startedAt,sample,140000).durationSec,143);
  assert.equal(getPlaybackTimeline(track,startedAt,{...sample,paused:true},145000).elapsedSec,130);
});
test('watchdog waits for healthy display and stale heartbeats cannot extend',()=> {
  assert.equal(getWatchdogDeadline({startedAt,durationSec:20,sample:null,trackId:'t'}),65000);
  assert.equal(getWatchdogDeadline({startedAt,durationSec:20,sample,trackId:'t'}),175000);
  const stale=recordPlaybackSample(sample,{...sample,currentTime:135},160000);
  assert.equal(stale.lastProgressAt,140000);
  assert.equal(getWatchdogDeadline({startedAt,durationSec:20,sample:stale,trackId:'t'}),175000);
  assert.equal(getWatchdogDeadline({startedAt,durationSec:20,sample,trackId:'other'}),65000);
});
