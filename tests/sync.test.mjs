// Tests for js/sync.js: the same game in every browser. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } }); // a failed fetch doesn't try JSONP

const { connect, forget, getHome, noteChange, setHome, sync } = await import('../js/sync.js');
const { complete, drop, getCash, isDone, isDropped, openGame, undo } = await import('../js/store.js');

const URL_ = 'https://script.google.com/macros/s/made-up/exec';
const KEY = 'test-key-0123456789abcdef';
const mission = (id, aliases = []) => ({ id, aliases, title: id, category: 'other', reward: 100 });
const list = [mission('mail-a'), mission('mail-b', ['event-b']), mission('mail-c')];

// A stand-in for the script's side, which is tested for real in code.test.mjs
let game;
let home;
let requests;
let answer;
function script({ done, undone, home: newHome }) {
  if (newHome !== undefined) home = newHome;
  for (const text of done?.split(',') || []) {
    const [id, reward, seconds] = text.split('.');
    game[id] = { reward: Number(reward), at: new Date(seconds * 1000).toISOString() };
  }
  for (const id of undone?.split(',') || []) delete game[id];
  const known = list.flatMap((m) => [m.id, ...m.aliases]);
  const cash = Object.values(game).reduce((sum, d) => sum + d.reward, 0);
  return { ok: true, missions: list, home, cash, done: Object.fromEntries(Object.entries(game).filter(([id]) => known.includes(id))) };
}
globalThis.fetch = async (address) => {
  const { key, ...params } = Object.fromEntries(new URL(address).searchParams);
  assert.equal(key, KEY);
  const ids = (text) => text.split(',').map((t) => t.split('.')[0]).join();
  requests.push(Object.fromEntries(Object.entries(params).map(([name, text]) => [name, ids(text)])));
  return { json: async () => answer(params) };
};

const finish = (m) => { complete(m); noteChange(m.id); };
const unfinish = (id) => { undo(id); noteChange(id); };
const newBrowser = () => { saved.clear(); openGame('live'); };
const open = () => connect({ url: URL_, key: KEY });

beforeEach(async () => {
  game = {};
  home = '';
  requests = [];
  answer = script;
  newBrowser();
  await open();
  requests = [];
});

test('tells the script once about a finished and an undone mission', async () => {
  finish(list[0]);
  await sync();
  await sync();
  unfinish('mail-a');
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-a' }, {}, { undone: 'mail-a' }]);
  assert.equal(getCash(), 0);
});

test('Safari and the home screen app show the same game', async () => {
  finish(list[0]);
  await sync();
  const safari = new Map(saved);

  newBrowser();
  assert.equal(getCash(), 0);
  await open();
  assert.equal(getCash(), 100);
  assert.ok(isDone('mail-a'));
  unfinish('mail-a');
  finish(list[1]);
  finish(list[2]);
  await sync();

  saved.clear();
  safari.forEach((v, k) => saved.set(k, v));
  openGame('live');
  assert.ok(isDone('mail-a'), 'still the old game, until it has synced');
  await sync();
  assert.equal(getCash(), 200);
  assert.deepEqual(['mail-a', 'mail-b', 'mail-c'].map(isDone), [false, true, true]);
  openGame('live');
  assert.equal(getCash(), 200, 'and it is saved');
});

test('adds up what was finished before the game was shared', async () => {
  // Both browsers have played on their own, and both finished mail-a.
  newBrowser();
  for (const m of [list[0], mission('mail-from-last-week')]) complete(m);
  await open();
  assert.equal(getCash(), 200);
  newBrowser();
  for (const m of [list[0], list[2]]) complete(m);
  await open();
  assert.equal(getCash(), 300);
});

test('keeps changes while offline, and only sends the last one', async () => {
  answer = () => { throw new TypeError('no network'); };
  finish(list[0]);
  await assert.rejects(sync(), { code: 'offline' });
  unfinish('mail-a');
  finish(list[2]);
  assert.equal(getCash(), 100);
  answer = script;
  requests = [];
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-c', undone: 'mail-a' }]);
  assert.equal(getCash(), 100);
});

test('sends a change made during a sync right after it', async () => {
  finish(list[0]);
  answer = (params) => { answer = script; unfinish('mail-a'); return script(params); };
  await sync();
  assert.deepEqual(requests, [{ done: 'mail-a' }, { undone: 'mail-a' }]);
  assert.ok(!isDone('mail-a'));
});

test('keeps its own game with a script that is too old to have one', async () => {
  for (const old of [{ ok: true, missions: list }, { ok: true, missions: list, saved: 0 }]) {
    answer = () => old;
    if (!isDone('mail-a')) finish(list[0]);
    requests = [];
    await sync();
    assert.equal(requests.length, 1);
    assert.equal(getCash(), 100);
  }
  answer = script;
  await sync();
  assert.equal(game['mail-a'].reward, 100);
});

test('a dropped mission is told as dropped, also the first time', async () => {
  const sent = [];
  answer = (params) => { sent.push(params.done); return { ...script({ ...params, done: undefined }), missions: list.slice(1) }; };
  drop('mail-a');
  noteChange('mail-a');
  await sync();
  assert.match(sent[0], /^mail-a\.drop\.\d{10}$/);
  assert.ok(isDropped('mail-a'), 'still, when the script leaves it out');
  assert.equal(getCash(), 0);
  saved.delete('missions.unsent.v2');
  await sync();
  assert.match(sent[1], /^mail-a\.drop\.\d{10}$/);
});

test('the demo keeps its own cash', async () => {
  finish(list[0]);
  openGame('demo');
  complete(mission('demo-1'));
  complete(mission('demo-2'));
  await sync();
  assert.equal(getCash(), 200);
  assert.deepEqual(Object.keys(game), ['mail-a']);
  openGame('live');
  assert.equal(getCash(), 100);
});

test('every browser gets the home address', async () => {
  const address = 'Eksempelvej 1, 1000 København K'; // made up
  setHome(address);
  assert.equal(getHome(), address, 'right away');
  await sync();
  await sync();
  assert.equal(requests.filter((r) => 'home' in r).length, 1, 'sent once');
  assert.equal(home, address);
  newBrowser();
  await open();
  assert.equal(getHome(), address);
  setHome('');
  await sync();
  assert.equal(home, '');
  assert.equal(getHome(), '');
});

test('keeps the home address for a script that does not know it yet', async () => {
  const address = 'Eksempelvej 1, 1000 København K';
  setHome(address);
  answer = (params) => { const { home: _, ...old } = script({ ...params, home: undefined }); return old; };
  await sync();
  assert.equal(getHome(), address);
  assert.equal(home, '');
  answer = () => { answer = script; setHome('Eksempelvej 2, 1000 København K'); return script({ home: address }); };
  await sync();
  assert.equal(home, 'Eksempelvej 2, 1000 København K', 'changed during the sync');
  home = ''; // a new script
  await open();
  assert.equal(home, 'Eksempelvej 2, 1000 København K');
  forget();
  assert.equal(getHome(), '');
});

test('sends many changes in parts', async () => {
  for (let i = 0; i < 90; i++) finish(mission(`mail-${i}`));
  await sync();
  assert.deepEqual(requests.map((r) => r.done.split(',').length), [40, 40, 10]);
  assert.equal(getCash(), 9000);
});
