import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import {
  canAuthenticateStaff, limitedStaffCredential, staffCredential, provisionLimitedStaffHash,
  limitedStaffRouteAllowed, isChatStaff, isConfiguredHrContact, planStaffCredentials
} from './staffPortalPolicy.js';
import { isStaffPortalRole, hasRoleAccess } from '../utils/rbac.js';

const hash = bcrypt.hashSync('synthetic-test-only-pass', 4);
const legacy = { id: 'a', role: 'NONE', username: 'noaccess_old', password: hash, isActive: true, unitId: 'unit-a' };
const portal = { ...legacy, username: 'employee.example', password: provisionLimitedStaffHash(hash) };
const admin = { ...legacy, username: 'manager.example', role: 'ADMIN', id: 'b' };
const terminal = { ...admin, role: 'DEVELOPER', staffProfile: { position: 'Sistema' } };

test('legacy NONE accounts do not silently activate; only marked passwords with valid individual username authenticate', async () => {
  assert.equal(canAuthenticateStaff(legacy), false);
  assert.equal(canAuthenticateStaff({ ...legacy, username: 'old-manual-login' }), false);
  assert.equal(canAuthenticateStaff({ ...portal, isActive: false }), false);
  assert.equal(canAuthenticateStaff({ ...portal, username: 'noaccess_bypass' }), false);
  assert.equal(canAuthenticateStaff({ ...portal, password: 'staffportal:v1:invalid' }), false);
  assert.equal(canAuthenticateStaff(portal), true);
  assert.equal(limitedStaffCredential(portal), hash);
  assert.equal(await bcrypt.compare('synthetic-test-only-pass', staffCredential(portal)), true);
  assert.equal(await bcrypt.compare('no', staffCredential(portal)), false);
  assert.equal(isStaffPortalRole('NONE'), false, 'customer mirror and badge role predicate remain closed');
  assert.equal(canAuthenticateStaff(admin), true);
});

test('limited role has no operational or administrative grant, including explicit NONE grant', () => {
  for (const role of ['RECEPTION','ADMIN','DEVELOPER','SUPERVISOR','ATTENDANT','BARMAN','CONSUMPTION','MARKETING','PROCUREMENT','DJ','SYSTEM','NONE']) {
    assert.equal(hasRoleAccess(portal, [role]), false, 'no grant: ' + role);
  }
});

test('only own profile, personal authentication, chat, notifications, own RH and permitted media routes are allowlisted', () => {
  for (const [method, route] of [
    ['GET','/api/auth/me'],['GET','/api/profile/me'],['PATCH','/api/profile/password'],['PATCH','/api/profile/me'],
    ['PATCH','/api/profile/preferences'], ['GET','/api/solides/me'],['GET','/api/notifications'],
    ['PATCH','/api/notifications/read-all'],['PATCH','/api/notifications/notif_123/read'],
    ['GET','/api/chat/contacts'],['GET','/api/chat/conversations/abc/messages'],
    ['POST','/api/chat/conversations/direct'],['POST','/api/chat/conversations/abc/messages'],
    ['GET','/api/chat/groups'],['POST','/api/chat/groups'], ['PATCH','/api/chat/groups/g/members/u'],
    ['PATCH','/api/chat/group-invites/uuid'],['POST','/api/chat/groups/g/leave'],
    ['GET','/api/media/team/unit-a/00000000-0000-0000-0000-000000000001.webp'],
    ['GET','/api/media/wallpapers/unit-a/00000000-0000-0000-0000-000000000001.webp']
  ]) assert.equal(limitedStaffRouteAllowed(method, route), true, method+' '+route);
  for (const [method, route] of [
    ['GET','/api/team'], ['GET','/api/stock'], ['POST','/api/checkin'], ['GET','/api/shifts/current'],
    ['GET','/api/solides/status'], ['GET','/api/solides/gestao/collaborators'], ['GET','/api/system'],
    ['GET','/api/clients'], ['GET','/api/media/client-avatar/unit-a/c'], ['GET','/api/media/lost-found/unit-a/00000000-0000-0000-0000-000000000001.webp'],
    ['PATCH','/api/notifications/abc/confirm'],['PATCH','/api/notifications/abc/decision'],
    ['POST','/api/notifications/hr/announce'],['GET','/api/profile/admin'],
    ['GET','/api/chat/unknown-future-endpoint'], ['DELETE','/api/chat/conversations/abc/messages']
  ]) assert.equal(limitedStaffRouteAllowed(method, route), false, method+' '+route);
});

test('only explicitly designated, active same-unit actual staff are HR contacts, never a customer terminal', () => {
  assert.equal(isChatStaff(legacy), false);
  assert.equal(isChatStaff(portal), true);
  assert.equal(isChatStaff(terminal), false);
  assert.equal(isConfiguredHrContact(admin, admin.unitId, 'a,b'), true);
  assert.equal(isConfiguredHrContact(admin, 'unit-b', 'a,b'), false);
  assert.equal(isConfiguredHrContact(admin, admin.unitId, 'a'), false);
  assert.equal(isConfiguredHrContact(admin, admin.unitId, ''), false);
  assert.equal(isConfiguredHrContact(terminal, terminal.unitId, 'a,b'), false);
  assert.equal(isConfiguredHrContact({ ...admin, isActive:false }, admin.unitId, 'b'), false);
});

test('explicit limited access provisioning is not implicit and only manager or DEV may enable it', () => {
  const req = (data, existing=legacy, actorRole='ADMIN', requestedRole='NONE') =>
    planStaffCredentials({ data, existing, actorRole, requestedRole });
  assert.deepEqual(req({ username:'new_name', password:'new-password' }), {
    portalEnabled:false, username:null, rawPassword:'', replaceWithRandom:false
  });
  assert.throws(()=>req({portalAccessEnabled:true, username:'new_name'}), {status:400});
  assert.throws(()=>req({portalAccessEnabled:true, username:'noaccess_new', password:'new-password'}), {status:400});
  assert.throws(()=>req({portalAccessEnabled:true, username:'new_name', password:'fresh-pass'},legacy,'SUPERVISOR'), {status:403});
  assert.throws(()=>req({portalAccessEnabled:'true', username:'new_name', password:'fresh-pass'}), {status:400});
  assert.deepEqual(req({portalAccessEnabled:true, username:'new_name', password:'fresh-pass'}), {
    portalEnabled:true, username:'new_name', rawPassword:'fresh-pass', replaceWithRandom:false
  });
  assert.equal(req({portalAccessEnabled:false},portal).replaceWithRandom,true);
  assert.equal(req({portalAccessEnabled:true, username:portal.username},portal).rawPassword,'');
  assert.throws(()=>req({portalAccessEnabled:true, username:'changed_name'},portal), {status:400});
  assert.throws(()=>req({username:portal.username},portal,'ADMIN','RECEPTION'), {status:400});
  assert.equal(req({username:portal.username,password:'new-sys-pass'},portal,'ADMIN','RECEPTION').portalEnabled,false);
});

test('limited staff can access only self web point routes',()=>{
 for(const [method,path] of [['GET','/api/solides/me/web-punch'],['POST','/api/solides/me/web-punch'],['DELETE','/api/solides/me/web-punch/credentials']])assert.equal(limitedStaffRouteAllowed(method,path),true);
 for(const [method,path] of [['POST','/api/solides/dp/web-punch'],['GET','/api/solides/me/web-punch/other'],['PATCH','/api/solides/me/web-punch'],['GET','/api/solides/me/web-punch/credentials']])assert.equal(limitedStaffRouteAllowed(method,path),false);
});