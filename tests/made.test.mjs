// Tests for "Make it a mission": js/made.js, js/sync.js and the real Code.gs together. Every place here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import vm from 'node:vm';
import { KEY, server } from './server.mjs';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
const { make, problemWith } = await import('../js/made.js');
const { arrivedAt, placesToGo } = await import('../js/arrival.js');
const { loadMissions } = await import('../js/missions.js');
const { complete, drop, openGame, undo } = await import('../js/store.js');
const { connect, getMade, noteChange, sync, useDemo } = await import('../js/sync.js');

const TODAY = '2026-12-14';
const SHOP = { name: 'Hat Market', area: 'Eksempelvej 1, Nørrebro', icon: 'cart', lat: 55.701234, lng: 12.501234 };
const moment = (day, time = '10:00') => Date.parse(`${day}T${time}:00+01:00`);
async function world({ isOld = false } = {}) {
  mock.timers.reset();
  saved.clear();
  const s = server({ now: moment(TODAY) });
  mock.timers.enable({ apis: ['Date'], now: moment(TODAY) });
  const w = { s, isOld, isOnline: true, sent: [], at(day, time) { s.later(moment(day, time) - s.context.Date.now()); mock.timers.setTime(moment(day, time)); }, find: (id) => loadMissions().find((m) => m.id === id) };
  globalThis.fetch = async (address) => {
    if (!w.isOnline) throw new TypeError('offline');
    const parameter = Object.fromEntries(new URL(address).searchParams);
    w.sent.push(parameter);
    if (!w.isOld) return { json: async () => s.get(parameter) };
    const { make: ignored, ...rest } = parameter; // a script from before
    const { made, ...answer } = s.get(rest);
    return { json: async () => answer };
  };
  openGame('live');
  await connect({ url: 'https://script.google.com/macros/s/made-up/exec', key: KEY });
  openGame('live');
  return w;
}
const kept = (s) => [...s.props].filter(([k]) => k.startsWith('made:'));

test('it’s on the list at once, and then in the script, for every device', async () => {
  const w = await world();
  w.isOnline = false;
  const id = make(SHOP, { title: '  Buy a   hat ', date: TODAY, time: '15:30' });
  const here = w.find(id);
  assert.deepEqual([here.title, here.time, here.category, here.chapter, here.lat, here.place, here.upcoming], ['Buy a hat', '15:30', 'groceries', 'afternoon', SHOP.lat, 'Hat Market, Eksempelvej 1, Nørrebro', undefined]);
  await assert.rejects(sync());
  assert.ok(getMade()[id], 'it waits');
  w.isOnline = true;
  await sync();
  assert.deepEqual([getMade(), kept(w.s).length], [{}, 1]);
  const there = w.find(id);
  assert.deepEqual([there.title, there.time, there.category, there.lat, there.lng, there.place, there.source], ['Buy a hat', '15:30', 'groceries', 55.70123, 12.50123, 'Hat Market, Eksempelvej 1, Nørrebro', 'made']);
  assert.deepEqual(w.s.get({ key: KEY, make: JSON.stringify({ id, title: 'Twice', date: TODAY, lat: 1, lng: 1 }) }).missions.map((m) => m.title), ['Buy a hat'], 'sent twice, it’s the same one');
});

test('finished, undone and dropped, also in another browser', async () => {
  const w = await world();
  const id = make(SHOP, { title: 'Buy a hat', date: TODAY });
  complete(w.find(id));
  noteChange(id);
  await sync(); // both in one go
  assert.ok(w.s.get().done[id]);
  assert.equal(w.s.get().left, 0);
  undo(id);
  noteChange(id);
  await sync();
  assert.equal(w.s.get().left, 1);
  drop(id);
  noteChange(id);
  await sync();
  assert.equal(w.find(id), undefined);
  assert.deepEqual(w.s.get().missions, []);
  w.at('2026-12-20');
  w.s.context.refresh();
  assert.equal(kept(w.s).length, 1, 'for Undo');
  w.at('2026-12-23');
  w.s.context.refresh();
  assert.equal(kept(w.s).length, 0);
});

test('until its day it’s upcoming, and after it overdue like a reminder', async () => {
  const w = await world();
  const soon = make(SHOP, { title: 'Look at a lamp', date: '2026-12-16' });
  const later = make(SHOP, { title: 'Look at a chair', date: '2026-12-24' });
  const seen = () => [soon, later].map((id) => w.find(id)?.chapter ?? null);
  assert.deepEqual(seen(), ['upcoming', null]);
  await sync();
  assert.deepEqual([seen(), kept(w.s).length], [['upcoming', null], 2]);
  w.at('2026-12-19');
  await sync();
  assert.deepEqual(seen(), ['heat', 'upcoming']);
  w.at('2026-12-25', '06:00'); // before the next boss
  assert.equal(w.s.get().stars, 1, '9 days late');
  w.at('2026-12-31');
  assert.equal(w.s.get().missions.find((m) => m.id === soon).chapter, 'cold');
});

test('it can be the boss, and it completes when I’m there', async () => {
  const w = await world();
  const id = make(SHOP, { title: 'Look at a lamp', date: '2026-12-10' }); // it waited offline
  await sync();
  w.at('2026-12-15', '08:00'); // today's was picked before
  await sync();
  assert.equal(w.s.get().boss.id, id);
  const today = make(SHOP, { title: 'Look at a chair', date: '2026-12-15' });
  await sync();
  const me = { lat: SHOP.lat, lng: SHOP.lng, accuracy: 10 };
  assert.equal(arrivedAt(placesToGo(loadMissions(), me), me)?.id, today);
});

test('an older script: it stays here, with whether it’s done, until the new one', async () => {
  const w = await world({ isOld: true });
  w.isOld = true;
  const id = make(SHOP, { title: 'Buy a hat', date: TODAY });
  complete(w.find(id));
  noteChange(id);
  await sync();
  assert.ok(getMade()[id]);
  assert.ok(!w.sent.some((p) => p.done?.includes(id)), 'it wouldn’t know that one');
  assert.ok(w.find(id));
  w.isOld = false;
  await sync();
  await sync();
  assert.deepEqual([getMade(), Boolean(w.s.get().done[id])], [{}, true]);
});

test('the title decides the category, and the place when it says nothing', async () => {
  const w = await world();
  const ids = [['Dentist', 'pin'], ['Look around', 'dumbbell'], ['Look around again', 'utensils']].map(([title, icon]) => make({ ...SHOP, icon }, { title, date: TODAY }));
  await sync();
  assert.deepEqual(ids.map((id) => w.find(id).category), ['health', 'gym', 'other']);
});

test('the script refuses what isn’t a mission, and never logs one', async () => {
  const { s } = await world();
  const good = { id: 'made-abcd1234', title: 'Buy a hat', date: TODAY, lat: 55.7, lng: 12.5 };
  for (const bad of ['{', 'null', '[]', '"x"', ...[{ id: 'done:x' }, { id: 5 }, { title: ' ' }, { date: '2026-13-40' }, { date: '2028-06-01' }, { date: '2020-01-01' }, { lat: 95 }, { lng: '12' }, { lat: null }].map((part) => JSON.stringify({ ...good, ...part }))]) {
    assert.deepEqual(s.get({ key: KEY, make: bad }).made, [], bad);
  }
  const html = '<img src=x onerror=alert(1)>';
  s.get({ key: KEY, make: JSON.stringify({ ...good, title: `Hat ${html}`.repeat(20), name: 'x'.repeat(5000), time: '25:00', category: 'debt', extra: 'no' }) });
  const [[, text]] = kept(s);
  const made = JSON.parse(text);
  assert.ok(made.title.length <= 70 && made.name.length <= 80);
  assert.deepEqual([made.time, made.category, made.extra], [undefined, undefined, undefined]);
  s.context.checkSetup();
  assert.doesNotMatch(JSON.stringify(s.log), /Eksempelvej|Buy a hat/);
  const many = vm.runInContext('MADE_KEEP', s.context);
  for (let i = 0; i < many + 5; i++) { if (i % 40 === 0) s.later(61000); s.get({ key: KEY, make: JSON.stringify({ ...good, id: `made-many${i}x` }) }); } // at most 60 requests a minute
  assert.equal(kept(s).length, many);
});

test('the form says what’s missing', () => {
  const today = '2026-12-14';
  assert.equal(problemWith({ title: 'Hat', date: today }, today), null);
  assert.match(problemWith({ title: '  ', date: today }, today), /title/);
  assert.match(problemWith({ title: 'Hat', date: '' }, today), /day/);
  assert.match(problemWith({ title: 'Hat', date: '2026-12-13' }, today), /over/);
  assert.match(problemWith({ title: 'Hat', date: '2028-01-01' }, today), /year/);
});

test('in the demo it stays in the browser', async () => {
  await world();
  useDemo();
  openGame('demo');
  const id = make(SHOP, { title: 'Buy a hat', date: TODAY });
  assert.ok(loadMissions().some((m) => m.id === id));
  assert.ok(getMade()[id]);
});
