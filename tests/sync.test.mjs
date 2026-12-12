// Tests for js/sync.js: telling the script what is finished. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } }); // a failed fetch doesn't try JSONP

const { connect, hasUnsent, noteChange, sync } = await import('../js/sync.js');
const { complete, openGame, undo } = await import('../js/store.js');

const URL_ = 'https://script.google.com/macros/s/made-up/exec';
const KEY = 'test-key-0123456789abcdef';
const mission = (id, aliases = []) => ({ id, aliases, title: id, category: 'other', reward: 100 });
let requests;
let answer;
globalThis.fetch = async (address) => {
  const params = Object.fromEntries(new URL(address).searchParams);
  assert.equal(params.key, KEY);
  const { done, undone } = params;
  requests.push({ ...(done && { done }), ...(undone && { undone }) });
  return { json: async () => answer(params) };
};
const list = [mission('mail-a'), mission('mail-b', ['event-b']), mission('mail-c')];
const good = () => ({ ok: true, saved: 1, missions: list });

beforeEach(async () => {
  saved.clear();
  openGame('live');
  requests = [];
  answer = good;
  await connect({ url: URL_, key: KEY });
  requests = [];
});

test('tells the script once about a finished and an undone mission', async () => {
  complete(list[0]);
  noteChange('mail-a', true);
  assert.ok(hasUnsent());
  await sync();
  await sync();
  undo('mail-a');
  noteChange('mail-a', false);
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-a' }, {}, { undone: 'mail-a' }]);
  assert.ok(!hasUnsent());
});

test('keeps changes while offline, and only sends the last one', async () => {
  answer = () => { throw new TypeError('no network'); };
  noteChange('mail-a', true);
  await assert.rejects(sync(), { code: 'offline' });
  noteChange('mail-a', false);
  noteChange('mail-c', true);
  answer = good;
  requests = [];
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-c', undone: 'mail-a' }]);
});

test('sends a change made during a sync right after it', async () => {
  noteChange('mail-a', true);
  answer = () => { answer = good; noteChange('mail-a', false); return good(); };
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-a' }, { undone: 'mail-a' }]);
});

test('waits for a script that is too old to understand it', async () => {
  noteChange('mail-a', true);
  answer = () => ({ ok: true, missions: list });
  await sync();
  assert.equal(requests.length, 1);
  assert.ok(hasUnsent());
  answer = good;
  await sync();
  assert.ok(!hasUnsent());
});

test('a new connection hears what was finished before', async () => {
  complete(list[0]);
  complete(mission('event-b'));
  complete(mission('mail-from-last-week'));
  await connect({ url: URL_, key: KEY });
  requests = [];
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-a,event-b' }]);
});

test('sends many changes in parts', async () => {
  for (let i = 0; i < 90; i++) noteChange(`mail-${i}`, true);
  await sync();
  assert.deepEqual(requests.map((r) => r.done.split(',').length), [40, 40, 10]);
});
