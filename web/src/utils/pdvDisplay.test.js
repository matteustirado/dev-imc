import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTargetPdvScreen, isOnSecondaryDisplay } from './pdvDisplay.js';

const primary = { isPrimary: true, left: 0, top: 0, width: 1920, height: 1080 };
const secondary = { isPrimary: false, left: -1280, top: 0, width: 1280, height: 1024 };

test('a single monitor never requests placement permission or opens PDV', async () => {
  const browser = { screen: { isExtended: false }, getScreenDetails() { throw new Error('unexpected'); } };
  await assert.rejects(resolveTargetPdvScreen(browser), /segundo monitor/);
});

test('always selects a confirmed non-primary display even when it is already current', async () => {
  const browser = { screen: { isExtended: true }, async getScreenDetails() { return { currentScreen: secondary, screens: [primary, secondary] }; } };
  assert.equal(await resolveTargetPdvScreen(browser), secondary);
});

test('unavailable permission or missing non-primary screen never falls back to primary', async () => {
  await assert.rejects(resolveTargetPdvScreen({ screen: { isExtended: true }, async getScreenDetails() { throw new Error('denied'); } }), /Autorize/);
  await assert.rejects(resolveTargetPdvScreen({ screen: { isExtended: true }, async getScreenDetails() { return { screens: [primary] }; } }), /não foi identificado/);
});

test('placement verification rejects primary and windows spanning the primary', () => {
  assert.equal(isOnSecondaryDisplay({ screenX: 0, screenY: 0, outerWidth: 1200, outerHeight: 900 }, secondary), false);
  assert.equal(isOnSecondaryDisplay({ screenX: -640, screenY: 0, outerWidth: 1200, outerHeight: 900 }, secondary), false);
  assert.equal(isOnSecondaryDisplay({ screenX: -1280, screenY: 0, outerWidth: 1280, outerHeight: 1024 }, secondary), true);
});
