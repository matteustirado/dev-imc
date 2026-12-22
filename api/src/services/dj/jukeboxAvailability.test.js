import test from 'node:test';
import assert from 'node:assert/strict';
import { remainingWaitMinutes, quotaRetryAt, rememberCooldown } from './jukeboxAvailability.js';
test('quota uses the request that brings remaining count below the maximum',()=>{const rows=[10,20,30,40,50,60].map(createdAt=>({createdAt:new Date(createdAt)}));assert.equal(quotaRetryAt(rows,5,60000),60020);assert.equal(quotaRetryAt(rows.slice(0,4),5,60000),null);assert.equal(remainingWaitMinutes(60020,20),1);});
test('recent events use the latest expiry; current and queued artists are indefinite',()=>{const r=new Map(),u=new Map();rememberCooldown(r,u,'a','ARTIST_COOLDOWN',1000);rememberCooldown(r,u,'a','ARTIST_COOLDOWN',2000);rememberCooldown(r,u,'a','ARTIST_COOLDOWN',1500);assert.equal(u.get('a'),2000);r.set('b','ARTIST_COOLDOWN');rememberCooldown(r,u,'b','ARTIST_COOLDOWN',5000);assert.equal(u.has('b'),false);});
