import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileCashLimitTx} from './cashLimitAlertTx.service.js';

function fixture() {
  const calls=[];
  const state={cashLimitAlertActive:false,amount:100,enabled:true,exists:true,recipientIds:['owner','manager'],noticeCount:0};
  const tx={
    $queryRaw:async (parts,...params)=>{calls.push({sql:parts.join('?'),params});return state.exists?[{id:'shift'}]:[]},
    unitSettings:{findUnique:async()=>({cashDrawerLimitActive:state.enabled,cashDrawerLimitValue:100})},
    shift:{findFirst:async args=>({id:'shift',openedById:'owner',cashLimitAlertActive:state.cashLimitAlertActive,initialBalance:state.amount,checkoutRecords:[],cashMovementRecords:[]}),updateMany:async args=>{state.cashLimitAlertActive=args.data.cashLimitAlertActive},update:async args=>{state.cashLimitAlertActive=args.data.cashLimitAlertActive}},
    auditEvent:{findFirst:async()=>null},
    user:{findMany:async args=>{calls.push({users:args.where});return state.recipientIds.map(id=>({id,role:'ADMIN'})).concat([{id:'system',role:'DEVELOPER',staffProfile:{position:'Sistema'}}])}},
    notification:{create:async args=>{state.noticeCount++;calls.push({notice:args.data});return {id:'notice'+state.noticeCount}}}
  };
  return {tx,state,calls};
}

test('persists notification and marker only on threshold crossing under unit-scoped row lock', async()=>{
  const {tx,state,calls}=fixture();
  const args={unitId:'unit-a',shiftId:'shift'};
  assert.equal((await reconcileCashLimitTx(tx,args)).id,'notice1');
  assert.match(calls[0].sql,/FOR UPDATE/);
  assert.deepEqual(calls[0].params,['shift','unit-a']);
  assert.equal(calls.find(c=>c.users).users.unitId,'unit-a');
  const notice=calls.find(c=>c.notice).notice;
  assert.equal(notice.metadata.kind,'CASH_DRAWER_LIMIT');
  assert.deepEqual(notice.recipients.create,[{userId:'owner'},{userId:'manager'}]);
  assert.equal(notice.requiresConfirmation,false);
  assert.equal(state.cashLimitAlertActive,true);
  assert.equal(await reconcileCashLimitTx(tx,args),null);
  assert.equal(state.noticeCount,1);
  state.amount=90;
  assert.equal(await reconcileCashLimitTx(tx,args),null);
  assert.equal(state.cashLimitAlertActive,false);
  state.amount=120;
  assert.equal((await reconcileCashLimitTx(tx,args)).id,'notice2');
  state.enabled=false;
  assert.equal(await reconcileCashLimitTx(tx,args),null);
  assert.equal(state.cashLimitAlertActive,false);
});
test('does not alert closed or foreign shift',async()=>{
  const {tx,state,calls}=fixture();
  state.exists=false;
  assert.equal(await reconcileCashLimitTx(tx,{unitId:'other',shiftId:'shift'}),null);
  assert.equal(calls.length,1);
  assert.equal(state.noticeCount,0);
});
