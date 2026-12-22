import test from 'node:test';
import assert from 'node:assert/strict';
import { groupMusicRequests } from './groupMusicRequests.js';
const music=(id,checkInId='a',subtotal=0)=>({uid:id,orderItemId:id,label:'Pedido de Música',qty:1,subtotal,checkInId});
test('groups only music for the same comanda, preserving individual IDs',()=>{const a=[{uid:'entry',label:'Entrada',qty:1,subtotal:100},music('1'),music('2'),music('3'),music('4'),music('5'),music('6','b')];const rows=groupMusicRequests(a);assert.equal(rows.length,3);assert.equal(rows[1].qty,5);assert.equal(rows[1].subtotal,0);assert.deepEqual(rows[1].requests.map(x=>x.uid),['1','2','3','4','5']);assert.equal(rows[2].uid,'6');assert.equal(a.length,7);});
test('keeps canceled and pending voids individual and sums paid amounts',()=>{const rows=groupMusicRequests([music('1','a',3),music('2','a',4),{...music('3'),isCanceled:true},music('4')],{'a:4':true});assert.equal(rows[0].subtotal,7);assert.equal(rows[0].qty,2);assert.equal(rows[1].uid,'3');assert.equal(rows[2].uid,'4');});
