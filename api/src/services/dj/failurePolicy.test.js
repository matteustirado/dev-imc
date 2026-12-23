import test from 'node:test';
import assert from 'node:assert/strict';
import {isPermanentClipFailure,matchesDisplayFailure,resumeOffsetSeconds} from './failurePolicy.js';
test('network stalls and temporary player problems do not disable a clip',()=>{
 for(const code of ['PRELOAD_TIMEOUT','PLAYBACK_STALLED','NO_VIDEO_ELEMENT','PLAYBACK_START_TIMEOUT','VIDEO_MEDIA_ERROR','LOGIN_REQUIRED','UNPLAYABLE'])assert.equal(isPermanentClipFailure(code,'Connection unavailable'),false);
});
test('explicitly removed or private videos may be disabled',()=>{
 assert.equal(isPermanentClipFailure(100,''),true);
 assert.equal(isPermanentClipFailure('PLAYER_ERROR','Este vídeo foi removido'),true);
 assert.equal(isPermanentClipFailure('PLAYER_ERROR','Este vídeo está indisponível no momento'),false);
});
test('stale preload or playback reports cannot affect the new song',()=>{
 const state={isPlaying:true,currentTrackId:'a',nextTrackId:'b',startedAt:'2026-01-01T00:00:00Z'};
 assert.equal(matchesDisplayFailure(state,{trackId:'b',isPreload:true}),true);
 assert.equal(matchesDisplayFailure(state,{trackId:'a',isPreload:true}),false);
 assert.equal(matchesDisplayFailure(state,{trackId:'a',startedAt:'2026-01-01T00:00:01Z'}),false);
 assert.equal(matchesDisplayFailure(state,{trackId:'a',startedAt:state.startedAt}),true);
 assert.equal(matchesDisplayFailure({...state,isPlaying:false},{trackId:'a'}),false);
});

test('reconnect uses actual sampled position, not elapsed offline time',()=>{
 const t={id:'a',startSec:10,endSec:180,durationSec:200}, startedAt='2026-01-01T00:00:00Z';
 assert.equal(resumeOffsetSeconds(t,{trackId:'a',startedAt,currentTime:99,duration:200},startedAt),89);
 assert.equal(resumeOffsetSeconds(t,{trackId:'a',startedAt,currentTime:500,duration:200},startedAt),169.5);
 assert.equal(resumeOffsetSeconds(t,{trackId:'b',startedAt,currentTime:99,duration:200},startedAt),0);
});