// Tests for js/status.js: what the pill and the notice say. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TROUBLE, ago, notice, pill } from '../js/status.js';

const fine = { tab: 'map', listTime: '14:02' };

test('says nothing when all is well', () => {
  assert.equal(pill(fine), null);
  assert.equal(pill({ ...fine, syncing: true }), null);
  assert.equal(notice(fine), null);
  assert.equal(notice({ ...fine, syncing: true, slow: true }), null);
});

test('a new version goes first, on both tabs', () => {
  const now = { ...fine, updateReady: true, offline: true };
  assert.equal(pill(now).action, 'update');
  assert.equal(pill({ ...now, tab: 'missions' }).action, 'update');
});

test('the list has its own notice, so there is no pill', () => {
  const now = { ...fine, tab: 'missions', offline: true };
  assert.equal(pill(now), null);
  assert.equal(notice(now).text, 'You’re offline. Showing the list from 14:02. What you finish now is sent later.');
});

test('offline, with and without a list', () => {
  assert.equal(pill({ ...fine, offline: true }).text, 'Offline · list from 14:02');
  assert.equal(pill({ ...fine, offline: true, listTime: null }).text, 'Offline');
  assert.equal(pill({ ...fine, offline: true, mapFailed: true, locationOff: true }).text, 'Offline · list from 14:02');
});

test('a script that does not answer', () => {
  assert.equal(pill({ ...fine, syncing: true, slow: true }).text, 'Still trying…');
  assert.deepEqual(pill({ ...fine, problem: 'unreachable' }), { text: 'No answer from the script', action: 'retry', label: 'Retry' });
  assert.equal(pill({ ...fine, problem: 'unreachable', syncing: true }).text, 'Trying again…');
  assert.equal(pill({ ...fine, problem: 'key' }).action, 'settings');
  // The notice stays while trying again, so the list doesn't jump.
  const again = notice({ ...fine, problem: 'unreachable', syncing: true });
  assert.equal(again.text, notice({ ...fine, problem: 'unreachable' }).text);
  assert.deepEqual([again.action, again.label], [undefined, 'Trying…']);
});

test('every problem has words for both places', () => {
  for (const problem of Object.keys(TROUBLE)) {
    assert.ok(pill({ ...fine, problem }).text);
    assert.ok(notice({ ...fine, problem }).text);
  }
});

test('the map, the location and an empty day', () => {
  const now = { ...fine, mapFailed: true, locationOff: true, allDone: true };
  assert.equal(pill(now).action, 'map');
  assert.equal(pill({ ...now, mapFailed: false }).action, 'location');
  assert.equal(pill({ ...now, mapFailed: false, locationOff: false }).text, 'No missions. Lay low.');
});

test('how long ago', () => {
  const now = new Date(2026, 11, 13, 14, 2).getTime();
  const before = (minutes) => ago(now - minutes * 60000, now);
  assert.deepEqual([-5, 0, 0.9, 1, 59, 60, 125, 60 * 24].map(before),
    ['just now', 'just now', 'just now', '1 min ago', '59 min ago', '1 hour ago', '2 hours ago', 'Sat 14:02']);
});

test('warns while the app still uses the old key', () => {
  const now = { ...fine, oldKey: '2026-12-21' };
  assert.deepEqual(pill(now), { text: 'Your old key stops Mon 21 Dec', action: 'settings', label: 'Settings' });
  assert.match(notice(now).text, /old key, which stops working on Mon 21 Dec\. Put the new one/);
  assert.equal(notice(now).action, 'settings');
  assert.equal(pill({ ...now, problem: 'busy' }).text, 'Too many requests', 'a problem goes first');
  assert.equal(notice({ ...now, offline: true }).action, undefined);
});
