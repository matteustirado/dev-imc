import { test } from 'node:test';
import assert from 'node:assert/strict';
import { programmingSchema, publicProgramming } from './siteProgramming.js';
const fixture = {id:'dj-1',type:'dj',days:[5,6,5],title:{pt:'DJ convidado',en:'Guest DJ',es:'DJ invitado'},description:{pt:'Set semanal'},start:'22:00',end:'03:00',imageUrl:'/api/media/site/cover.webp',published:true};
test('supports weekly recurring entries and overnight time',()=> {
  const data=programmingSchema.parse([fixture]); assert.deepEqual(data[0].days,[5,6]); assert.equal(data[0].end,'03:00');
});
test('only explicit published entries are public, and media is resolved',()=>{
  const data=publicProgramming([fixture,{...fixture,id:'private',published:false}],url=>'https://example.invalid'+url);
  assert.equal(data.length,1); assert.equal(data[0].imageUrl,'https://example.invalid/api/media/site/cover.webp'); assert.equal('published' in data[0],false);
});
test('rejects invalid time, unsafe media, unknown kind and duplicate id',()=>{
  for (const patch of [{days:[7]},{end:''},{start:'24:00'},{end:fixture.start},{imageUrl:'javascript:alert(1)'},{imageUrl:'/api/media/../private'},{type:'other'}]) assert.equal(programmingSchema.safeParse([{...fixture,...patch}]).success,false);
  assert.equal(programmingSchema.safeParse([fixture,fixture]).success,false);
});
test('missing or corrupted configuration returns no public content',()=>{assert.deepEqual(publicProgramming(null),[]);assert.deepEqual(publicProgramming([{...fixture,published:'true'}]),[]);});
test('requires a photo to publish, but permits draft without a photo',()=>{assert.equal(programmingSchema.safeParse([{...fixture,imageUrl:''}]).success,false);assert.equal(programmingSchema.safeParse([{...fixture,imageUrl:'',published:false}]).success,true);});
