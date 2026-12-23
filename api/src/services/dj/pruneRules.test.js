import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRemoval, cinematicSegmentsWithinTrim } from './pruneRules.js';
const track={kind:'MUSIC',status:'ACTIVE',startSec:0,endSec:null,durationSec:600,playCount:0,_count:{queueItems:0}};
test('only duration strictly above ten minutes counts, after trim',()=>{
 assert.equal(classifyRemoval(track,null),null);
 assert.equal(classifyRemoval({...track,durationSec:620,startSec:20},null),null);
 assert.equal(classifyRemoval({...track,durationSec:601},null).reason,'DURATION_OVER_600');
});
test('interior 30s music-offtopic and actual matching duration only',()=>{
 const row={cinematicChecked:true,durationSec:600,cinematicSegments:[[0,45],[90,121],[130,159],[200,230],[550,600]]};
 assert.deepEqual(classifyRemoval(track,row).cinema,[[90,121]]);
 assert.equal(classifyRemoval({...track,startSec:120},row),null);
 assert.equal(classifyRemoval(track,{...row,durationSec:601}),null);
});
test('protects history and non-music assets',()=>{
 assert.equal(classifyRemoval({...track,durationSec:650,playCount:1},null).action,'ARCHIVE');
 assert.equal(classifyRemoval({...track,durationSec:650,_count:{queueItems:1}},null).action,'ARCHIVE');
 assert.equal(classifyRemoval({...track,durationSec:650,kind:'COMMERCIAL'},null),null);
 assert.deepEqual(cinematicSegmentsWithinTrim([[5,100],[6,36],[50,81]],0,600),[[50,81]]);
});
