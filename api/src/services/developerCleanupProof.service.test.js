import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanupDigest,createCleanupProofs,validBackup} from './developerCleanupProof.service.js';
const actor={id:'u1',unitId:'a'};
test('manual cleanup proof bound to actor, unit, target, digest and one use',()=>{
 const s=createCleanupProofs(),t=s.issue(actor,'shift','1','a');
 for(const args of [[{...actor,id:'u2'},'shift','1',t,'a'],[{...actor,unitId:'b'},'shift','1',t,'a'],[actor,'checkin','1',t,'a'],[actor,'shift','2',t,'a'],[actor,'shift','1',t,'b']])assert.equal(s.consume(...args),false);
 assert.equal(s.consume(actor,'shift','1',t,'a'),true);assert.equal(s.consume(actor,'shift','1',t,'a'),false);
});
test('manual cleanup proof expires',()=>{let n=0;const s=createCleanupProofs({now:()=>n,ttl:10});const t=s.issue(actor,'shift','1','a');n=10;assert.equal(s.consume(actor,'shift','1',t,'a'),false)});
test('impact digest changes with actual record or stock changes',()=>{const r={id:'checkin',status:'OPEN',shift:{id:'s',status:'OPEN'},_count:{orders:1},orders:[{id:'order',status:'OPEN',totalAmount:'2',items:[{id:'item',quantity:'1',stockMovementRecords:[{id:'m',kind:'CONSUMPTION',quantity:'1'}]}]}]};const d=cleanupDigest('checkin',r,0);assert.equal(cleanupDigest('checkin',r,0),d);assert.notEqual(cleanupDigest('checkin',r,1),d);r.orders[0].items[0].quantity='2';assert.notEqual(cleanupDigest('checkin',r,0),d);assert.equal(validBackup('BKP-20261225'),true);assert.equal(validBackup(' '),false)});
