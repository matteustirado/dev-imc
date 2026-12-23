import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPeopleRecords,evaluationDates} from './solidesPeopleRecords.js';
const members=[{externalId:'1',name:'A',position:'Bar',department:'Bar'}];
test('occurrences and feedback are separately scoped and private fields redacted',()=>{
 const rows=[{id:2,colaborador:{id:1,nome:'A',cpf:'secret'},typeIncident:'Feedback',comment:'Bom'},{id:3,colaborador:{id:999,nome:'Other'},typeIncident:'Feedback'},{id:4,colaborador:{id:1},typeIncident:'Atraso',value:'100'}];
 assert.equal(projectPeopleRecords('feedback',rows,members).length,1);assert.equal(projectPeopleRecords('incidents',rows,members).length,1);
 assert.doesNotMatch(JSON.stringify(projectPeopleRecords('feedback',rows,members)),/secret|Other/);
});
test('evaluation excludes external evaluators and documents and invalid criteria',()=>{
 const r=projectPeopleRecords('reviews',[{evaluationId:2,ratedId:1,evaluatorId:8,evaluatorDocument:'secret',ratedDocument:'secret',criterions:[{entrega:4,cpf:'secret'}]}],members);
 assert.equal(r[0].evaluator,null);assert.deepEqual(r[0].criteria,[{label:'entrega',grade:4}]);assert.doesNotMatch(JSON.stringify(r),/secret/);
});
test('profiler excludes salary, email and out-of-unit people',()=>{
 const r=projectPeopleRecords('profiler',[{id:1,perfil:'EC',salary:'secret',email:'secret'},{id:9,perfil:'AA'}],members);
 assert.equal(r.length,1);assert.doesNotMatch(JSON.stringify(r),/secret/);
});
test('date constraints reject unbounded and invalid requests',()=>{
 const now=new Date('2026-12-23T08:00:00Z');
 assert.deepEqual(evaluationDates({from:'2026-12-01',to:'2026-12-23'},now).params,{data_inicial:'01/12/2026',data_final:'23/12/2026'});
 assert.throws(()=>evaluationDates({from:'2024-12-01',to:'2026-12-23'},now),{status:400});
});