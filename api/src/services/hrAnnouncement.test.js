import test from 'node:test';
import assert from 'node:assert/strict';
import {canManageHrAnnouncements,isAnnouncementRecipient,parseHrAnnouncement,isSameAnnouncement} from './hrAnnouncement.service.js';

const actor={id:'a',role:'ADMIN',unitId:'u'};
const draft={title:' Aviso ',body:' Mensagem ',requestId:'cdd07ff9-baf0-4332-974a-b9f4e9b96b63',audience:'UNIT'};
test('somente gerente da unidade publica',()=>{
  assert.equal(canManageHrAnnouncements(actor),true);
  for(const role of ['DEVELOPER','NONE','SUPERVISOR','BARMAN','CLIENT'])assert.equal(canManageHrAnnouncements({...actor,role}),false);
  assert.equal(canManageHrAnnouncements({...actor,unitId:null}),false);
});
test('destinatários ativos da unidade, nenhum terminal de sistema',()=>{
  const staff={isActive:true,unitId:'u',role:'BARMAN',username:'atendente',password:'$2b$10$'+'a'.repeat(53)};
  assert.equal(isAnnouncementRecipient(staff,'u'),true);
  assert.equal(isAnnouncementRecipient({...staff,role:'NONE',username:'noaccess_legacy'},'u'),false);
  assert.equal(isAnnouncementRecipient({...staff,unitId:'outra'},'u'),false);
  assert.equal(isAnnouncementRecipient({...staff,isActive:false},'u'),false);
  assert.equal(isAnnouncementRecipient({...staff,role:'DEVELOPER',staffProfile:{position:'Sistema'}},'u'),false);
});
test('limites, público e chave única do envio',()=>{
  const result=parseHrAnnouncement(draft);
  assert.equal(result.title,'Aviso');
  assert.equal(result.body,'Mensagem');
  for(const invalid of [{body:' '},{title:'a'.repeat(121)},{body:'a'.repeat(2001)},{audience:'GLOBAL'},{requestId:'abc'}])assert.equal(parseHrAnnouncement({...draft,...invalid}),null);
});
test('repetição aceita só o mesmo autor, unidade e mensagem',()=>{
  const parsed=parseHrAnnouncement(draft);
  const row={unitId:'u',createdById:'a',metadata:{type:'HR_ANNOUNCEMENT'},title:'Aviso',body:'Mensagem'};
  assert.equal(isSameAnnouncement(row,actor,parsed),true);
  assert.equal(isSameAnnouncement(row,{...actor,unitId:'v'},parsed),false);
  assert.equal(isSameAnnouncement(row,actor,{...parsed,body:'Outro'}),false);
});
