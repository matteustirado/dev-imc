import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTrackTiming, effectiveDuration } from './trackTiming.js';
test('a música mantém duração original e reproduz trecho escolhido', () => {
  assert.deepEqual(validateTrackTiming(237, 4, 235), {startSec:4,endSec:235});
  assert.equal(effectiveDuration({durationSec:237,startSec:4,endSec:235}),231);
  assert.equal(effectiveDuration({durationSec:237,startSec:4,endSec:null}),233);
  assert.equal(effectiveDuration({durationSec:237}),237);
});
test('validação bloqueia cortes inválidos antes da escrita', () => {
  for(const args of [[0,0,null],[60,-1,null],[60,60,null],[60,2,2],[60,3,61],[60,1.2,30]]) assert.throws(()=>validateTrackTiming(...args),{status:400});
});
