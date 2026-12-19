// Tests for js/sync.js: the same game in every browser. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });

const { connect, forget, getCached, getDecisions, getHome, getMine, getSettings, getMoneyChanges, getSlept, noteChange, noteMoney, parseConnection, setDecisions, setHome, setMine, setSlept, sync } = await import('../js/sync.js');
const { allDone, complete, drop, getCash, isDone, isDropped, openGame, undo } = await import('../js/store.js');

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

/* ---------- The key ---------- */

test('only takes an Apps Script address, because that gets the key', () => {
  for (const address of ['http://script.google.com/macros/s/made-up/exec', 'https://script.google.com.evil.example/macros/s/made-up/exec', 'https://evil.example/macros/s/made-up/exec',
    'https://script.google.com@evil.example/macros/s/made-up/exec', 'https://script.google.com/macros/s/made-up/dev', 'javascript:alert(1)', '']) {
    assert.throws(() => parseConnection(address, KEY), { code: 'address' }, address);
  }
  assert.deepEqual(parseConnection(` ${URL_} `, ` ${KEY} `), { url: URL_, key: KEY });
  assert.throws(() => parseConnection(URL_, ' '), { code: 'no-key' });
  // The key field still has the old key when I paste the whole new address.
  assert.deepEqual(parseConnection(`${URL_}?key=new`, KEY), { url: URL_, key: 'new' });
});

test('a new key for the same script keeps the game and what was not sent yet', async () => {
  finish(list[0]);
  await sync();
  answer = (params) => ({ ...script(params), oldKey: '2026-12-21' });
  await sync();
  assert.equal(getCached().oldKey, '2026-12-21');
  answer = () => { throw new TypeError('no network'); };
  unfinish('mail-a');
  finish(list[2]);
  await assert.rejects(sync());
  answer = script;
  requests = [];
  await open();
  assert.deepEqual(requests, [{}, { done: 'mail-c', undone: 'mail-a' }], 'not everything again');
  assert.equal(getCash(), 100);
  assert.equal(getCached().oldKey, null);
  assert.equal(getSettings().key, KEY);
});

test('what can go wrong has its own message, and never runs the answer as a script', async () => {
  const online = { configurable: true, value: { onLine: true } };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', online);
  try {
    for (const [answers, code] of [
      [() => { throw new TypeError('blocked by CORS'); }, 'unreachable'], [() => { throw new SyntaxError('<!doctype html>'); }, 'unreachable'],
      [() => ({ ok: false, error: 'unauthorized' }), 'key'], [() => ({ ok: false, error: 'busy' }), 'busy'], [() => ({ ok: false, error: 'failed' }), 'server'], [() => null, 'server'],
    ]) {
      answer = answers;
      requests = [];
      await assert.rejects(sync(), { code });
      assert.equal(requests.length, 1, 'asked once');
    }
  } finally { Object.defineProperty(globalThis, 'navigator', before); }
});

/* ---------- My character ---------- */

// The new script, also a stand-in
const DAY = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
let mine;
let raws;
function newScript(params) {
  raws.push(params);
  for (const name of ['home', 'office', 'name', 'job', 'sleep']) if (params[name] !== undefined) mine[name] = params[name];
  for (const text of params.done?.split(',') || []) {
    const [id, reward, seconds, kind] = text.split('.');
    game[id] = { reward: Number(reward) || 0, at: new Date(seconds * 1000).toISOString(), ...(kind && { kind }) };
  }
  for (const id of params.undone?.split(',') || []) delete game[id];
  const known = list.flatMap((m) => [m.id, ...m.aliases]);
  return { ok: true, missions: list, home: '', office: '', name: '', job: '', ...mine, log: { since: DAY, date: DAY, days: {} }, images: {},
    cash: Object.values(game).reduce((sum, d) => sum + d.reward, 0),
    done: Object.fromEntries(Object.entries(game).filter(([id, d]) => known.includes(id) || d.kind)) };
}
const gym = { ...mission('mail-a'), category: 'gym' };
const meal = { id: `meal-${DAY}-1`, category: 'meal', reward: 20 };

test('what counts for the character is told with its kind, and shared', async () => {
  mine = {}; raws = []; answer = newScript;
  finish(gym);
  finish(meal);
  finish({ ...mission('work-x'), category: 'work', shift: { from: '09:00', to: '17:00' } });
  finish(list[2]);
  await sync();
  assert.deepEqual(Object.fromEntries(Object.entries(game).map(([id, d]) => [id, d.kind])), { 'mail-a': 'gym', [meal.id]: 'meal', 'work-x': 'shift', 'mail-c': undefined });
  newBrowser();
  await open();
  assert.equal(getCash(), 320);
  assert.equal(allDone()[meal.id].kind, 'meal', 'also what is on no list');
  unfinish(meal.id);
  await sync();
  assert.ok(!game[meal.id]);
  assert.equal(getCash(), 300);
});

test('undone in one browser is undone in the other', async () => {
  mine = {}; raws = []; answer = newScript;
  finish(meal);
  await sync();
  delete game[meal.id];
  await sync();
  assert.ok(!isDone(meal.id));
  assert.equal(getCash(), 0);
});

test('waits for the new script with what the old one does not understand', async () => {
  mine = {}; raws = [];
  finish(gym);
  finish(meal);
  setMine('office', 'Eksempelvej 2, 1000 København K');
  setSlept(DAY, 7.5);
  requests = [];
  const sentToOld = [];
  answer = (params) => { if (params.done) sentToOld.push(params.done); return script({ ...params, sleep: undefined }); };
  await sync();
  assert.equal(requests[0].done, 'mail-a', 'the meal stays here');
  assert.ok(sentToOld.every((text) => /^mail-a\.100\.\d{10}$/.test(text)), 'an old script refuses the kind');
  assert.deepEqual([getCash(), allDone()['mail-a'].kind, isDone(meal.id)], [120, 'gym', true], 'and nothing is lost meanwhile');
  assert.equal(requests.length, 1, 'without asking again and again');
  await sync();
  assert.equal(getCash(), 120);
  answer = newScript;
  await sync();
  assert.deepEqual([game['mail-a'].kind, game[meal.id].kind], ['gym', 'meal']);
  assert.deepEqual(mine, { office: 'Eksempelvej 2, 1000 København K', sleep: `${DAY}.7.5` });
  assert.deepEqual([getCash(), getSlept().unsent, getMine('office')], [120, false, mine.office]);
  raws = [];
  await sync();
  assert.deepEqual(raws, [{}], 'everything is told');
  assert.equal(getCached().log.date, DAY);
});

test('the office and the name go with the connection', async () => {
  mine = {}; raws = []; answer = newScript;
  await connect({ url: URL_, key: KEY }, { name: 'Robin', office: 'Eksempelvej 2', job: 'Eksempel, eksempel.example' });
  assert.deepEqual(mine, { name: 'Robin', office: 'Eksempelvej 2', job: 'Eksempel, eksempel.example' });
  newBrowser();
  await open();
  assert.equal(getMine('name'), 'Robin');
  forget();
  assert.deepEqual(['home', 'office', 'name', 'job'].map(getMine), ['', '', '', '']);
});

/* ---------- My cash ---------- */

const money = (amount) => ({ at: '2026-12-14T10:00:00.000Z', kind: 'set', amount });
const knowsCash = (log) => (params) => {
  for (const { id, ...entry } of JSON.parse(params.money || '[]')) log[id] = entry;
  return { ...script(params), money: { entries: Object.entries(log).map(([id, entry]) => ({ id, ...entry })), paydays: [] } };
};

test('sends the changes of my cash until the script has them', async () => {
  noteMoney('money-a', money(5));
  await sync();
  assert.deepEqual(Object.keys(getMoneyChanges()), ['money-a'], 'an older script does not take them');
  const log = {};
  answer = knowsCash(log);
  for (let i = 0; i < 14; i++) noteMoney(`money-${i}`, money(i));
  requests = [];
  await sync();
  assert.equal(Object.keys(log).length, 15);
  assert.equal(requests.length, 2, 'at most 10 at once');
  assert.deepEqual(getMoneyChanges(), {});
  assert.equal(getCached().money.entries.length, 15);
});

test('keeps a change of my cash that I made during a sync', async () => {
  const log = {};
  noteMoney('money-a', money(5));
  const first = knowsCash(log);
  answer = (params) => { answer = knowsCash(log); noteMoney('money-a', { ...money(5), undone: true }); return first(params); };
  await sync();
  assert.equal(log['money-a'].undone, true);
  assert.deepEqual(getMoneyChanges(), {});
});

test('forgetting the connection also forgets my cash', () => {
  noteMoney('money-a', money(5));
  setMine('costs', '[]');
  forget();
  assert.ok(![...saved.keys()].some((k) => /money|costs/.test(k)));
});

test('sends what I decided about invites until the script has it, and forgets it with the connection', async () => {
  const at = '2026-12-14T08:00:00.000Z';
  setDecisions({ 'chat-a': { status: 'in', at, unsent: true }, 'chat-b': { status: 'pass', at, unsent: true } });
  await sync();
  assert.deepEqual(Object.keys(getDecisions()), ['chat-a', 'chat-b'], 'an older script has no invites: they wait');
  let sent = null;
  answer = (params) => { sent = params.invite; return { ...script(params), invites: [] }; };
  await sync();
  assert.equal(sent, 'chat-a.in.1797235200,chat-b.pass.1797235200');
  assert.deepEqual(getDecisions(), {});
  assert.deepEqual(getCached().invites, []);
  setDecisions({ 'chat-c': { status: 'maybe', at, unsent: true } });
  forget();
  assert.ok(![...saved.keys()].some((k) => k.startsWith('missions.invites')));
});
