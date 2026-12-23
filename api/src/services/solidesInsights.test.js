import test from 'node:test';
import assert from 'node:assert/strict';
import {projectGestaoInsights} from './solidesInsights.js';
const employee=(id,name,extra={})=>({id,name,active:true,unity:{name:'Ipanema'},birthDate:'29/02/2000',dateAdmission:'01/01/2026',dateDismissal:null,cpf:'private',email:'private',...extra});
test('scopes to exact unit; projects only necessary fields',()=>{
 const x=projectGestaoInsights([employee(1,'Ana'),employee(2,'Bia',{senior:{id:1,name:'Ana'},departament:{name:'Bar'}}),employee(3,'Outside',{unity:{name:'Outra'}})],'Ipanema','2026-12-23');
 assert.equal(x.people.active,2);assert.equal(x.organization[1].managerId,'1');assert.equal(x.birthdays[0].birthday,'02-29');
 assert.doesNotMatch(JSON.stringify(x),/private|2000|Outside/);
});
test('unknown dates are not reported as proven turnover',()=>{
 const x=projectGestaoInsights([employee(1,'Ana',{dateAdmission:null}),employee(2,'Bia',{active:false,dateDismissal:null})],'Ipanema','2026-12-23');
 assert.equal(x.coverage.missingAdmission,1);assert.equal(x.coverage.missingDismissal,1);assert.ok(x.turnover.every(x=>x.rate===null));
});
test('does not infer cross-unit management or dismissal',()=>{
 const x=projectGestaoInsights([employee(1,'Ana',{senior:{id:3,name:'Outside'}}),employee(2,'Bia',{active:false,dateDismissal:'20/12/2026'}),employee(3,'Outside',{unity:{name:'Outra'}})],'Ipanema','2026-12-23');
 assert.equal(x.organization[0].managerId,null);assert.deepEqual(x.departures.map(x=>x.name),['Bia']);assert.equal(x.turnover.at(-1).dismissals,1);
});
test('rejects duplicate identifiers',()=>assert.throws(()=>projectGestaoInsights([employee(1,'Ana'),employee(1,'Bia')],'Ipanema','2026-12-23')));