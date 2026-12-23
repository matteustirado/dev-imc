import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionStatus} from './PeopleDashboardStatus.js';
const gestao={gestao:{configured:true,linksEnabled:true,catalogWriteAvailable:true,writeAvailable:false},dp:{configured:false}};
const sync={enabled:true,configured:true,lastSyncedAt:'2026-12-23T00:00:00Z'};
const insights={people:{active:32},coverage:{managerLinks:0,missingAdmission:0,missingDismissal:0,missingBirthdays:0},turnover:[{rate:0},{rate:null}]};
const state=(capability,integration=gestao,s=sync,i=insights,native={available:true},audit=true)=>sectionStatus({capability},integration,s,i,native,audit);
test('honest capability state distinguishes verified native workflows and unavailable ones',()=>{
  for(const cap of ['native-training','native-onboarding','native-survey','native-pdi','native-suggestion']) {
    assert.equal(state(cap),'green');
    assert.equal(state(cap,gestao,sync,insights,{available:false}),'red');
  }
  assert.equal(state(null),'red');
  assert.equal(state('directory'),'yellow');
  assert.equal(state('official-catalogs'),'green');
  assert.equal(state('connection'),'yellow');
  assert.equal(state('records-feedback'),'yellow');
  assert.equal(state('records-reviews'),'yellow');
  assert.equal(state('records-profiler'),'green');
  assert.equal(state('catalog-wages'),'yellow');
});
test('incomplete official source coverage remains partial rather than inferred',()=>{
  assert.equal(state('insights-organization'),'yellow');
  assert.equal(state('insights-turnover'),'yellow');
  assert.equal(state('insights-birthdays'),'green');
  assert.equal(state('insights-termination'),'green');
  assert.equal(state('insights-birthdays',gestao,sync,null),'red');
});
test('audit requires confirmed history query; synchronization requires successful snapshot',()=>{
  assert.equal(state('sync-audit'),'green');
  assert.equal(state('sync-audit',gestao,sync,insights,{available:true},false),'yellow');
  assert.equal(state('sync'),'green');
  assert.equal(state('sync',gestao,{...sync,lastSyncedAt:null}),'yellow');
  assert.equal(state('sync',gestao,{...sync,lastError:'INCOMPLETE_SNAPSHOT'}),'yellow');
  assert.equal(state('sync',gestao,{enabled:false}),'red');
});
test('DP token alone never indicates a validated operation',()=>{
 const tokenOnly={...gestao,dp:{configured:true,readEnabled:false}};
 const staged={...gestao,dp:{configured:true,readEnabled:true}};
 assert.equal(state('connection',tokenOnly),'yellow');
 assert.equal(state('dp-schedules',tokenOnly),'red');
 assert.equal(state('dp-schedules',staged),'yellow');
 assert.equal(state('dp-adjustments',staged),'yellow');
});
