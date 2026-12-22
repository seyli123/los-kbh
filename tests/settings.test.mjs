// Tests for the settings: what each page saves, and only that, the words of the menu, and the stations. How it looks and moves
// needs a browser, see CLAUDE.md, "Testing". Every name, address and amount here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const { me, mineChanges } = await import('../js/settings-me.js');
const { cash, costChange, costProblem } = await import('../js/settings-cash.js');
const { heistChanges, heistProblem } = await import('../js/settings-heists.js');
const { connection } = await import('../js/settings-connection.js');
const { playlistsFor } = await import('../js/settings-radio.js');
const { menuNow, summaryOf, syncedShort } = await import('../js/settings-menu.js');
const { getMine, setMine } = await import('../js/sync.js');
const radio = await import('../js/radio.js');

const live = () => saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'k' }));
beforeEach(() => { saved.clear(); live(); });

/* ---------- Saving one page ---------- */

test('ME saves only the fields that changed, and nothing of another page', () => {
  setMine('home', 'Eksempelvej 1, 2200 København N');
  setMine('costs', '[]');
  me.view(); // what the fields begin with
  const before = new Map(saved);
  const field = (value) => ({ value });
  me.save({ elements: { nickname: field('  Robin   Doe '), home: field('Eksempelvej 1, 2200 København N'), office: field(''), job: field('') } });
  const changed = [...saved.keys()].filter((key) => saved.get(key) !== before.get(key));
  assert.deepEqual(changed, ['missions.name.v1']);
  assert.equal(getMine('name'), 'Robin Doe');
});

test('ME: an emptied field is a change, one from another browser isn’t undone', () => {
  assert.deepEqual(mineChanges({ home: '', office: 'B' }, { home: 'A', office: 'B' }), { home: '' });
  setMine('office', 'Old Street 1');
  me.view();
  setMine('office', 'New Street 2'); // came in with a sync while the page was open
  const field = (value) => ({ value });
  me.save({ elements: { nickname: field('Kim'), home: field(''), office: field('Old Street 1'), job: field('') } });
  assert.equal(getMine('office'), 'New Street 2');
});

test('CASH: names, amounts, and where the problem is', () => {
  const row = (more) => ({ id: 'a', name: 'Bike', typed: '149', day: null, ...more });
  assert.equal(costProblem([row()]), null);
  assert.deepEqual(['name', 'amount', 'amount', 'amount'], [{ name: '' }, { typed: '' }, { typed: 'x' }, { typed: '0' }].map((more) => costProblem([row(), row({ id: 'b', ...more })]).field));
  assert.equal(costProblem([row(), row({ id: 'b', name: '' })]).id, 'b');
});

test('CASH: `since` stays unless the day changes, nothing changed is nothing, and another browser’s payment stays', () => {
  const old = [{ id: 'a', name: 'Bike', amount: 149, day: 3, since: '2026-11-01' }];
  const row = { id: 'a', name: 'Bike', typed: '149', day: 3 };
  assert.equal(costChange([row], old), null);
  assert.equal(JSON.parse(costChange([{ ...row, typed: '1.200' }], old))[0].since, '2026-11-01');
  assert.equal(JSON.parse(costChange([{ ...row, day: 4 }], old))[0].since, undefined);
  assert.equal(costChange([], old), '');
  const theirs = { id: 'b', name: 'Music', amount: 99, day: null };
  assert.deepEqual(JSON.parse(costChange([], old, [...old, theirs])), [theirs]);
  assert.deepEqual(JSON.parse(costChange([{ ...row, name: 'Bicycle' }], old, [...old, theirs])).map((c) => c.name), ['Bicycle', 'Music']);
});

const heist = { id: 'h1', name: 'The Rome Job', target: 12000, deadline: '2027-06-01', cut: 1000, autoCut: false, created: '2026-10-01T08:00:00.000Z', steps: [{ id: 's1', title: 'Book the flights', due: '2027-01-05', estimate: 900 }] };
const form = ({ created, ...rest } = heist) => structuredClone(rest);

test('HEISTS: only what changed is sent', () => {
  const other = { ...heist, id: 'h2', name: 'The Bike Job' };
  assert.deepEqual(heistChanges([form(), form(other)], [heist, other]), []);
  const changes = heistChanges([form(), { ...form(other), target: 9000 }], [heist, other]);
  assert.deepEqual(changes.map(([id, h]) => [id, h.target, h.created]), [['h2', 9000, heist.created]]);
  assert.deepEqual(heistChanges([form()], [heist, other]), [['h2', { gone: true }]]);
  const [[id, made]] = heistChanges([form(), { ...form(other), id: 'new', cut: null }], [heist], { cutFor: () => 750, now: 0 });
  assert.deepEqual([id, made.cut, made.created], ['new', 750, '1970-01-01T00:00:00.001Z']);
});

test('HEISTS: the problem, and its field', () => {
  const wrong = (more, before = []) => heistProblem([{ ...form(), ...more }], before, '2026-12-22');
  assert.equal(wrong({}), null);
  const at = (more, before) => { const p = wrong(more, before); return p && [p.step, p.field].filter(Boolean).join('.'); };
  assert.deepEqual([{ name: '' }, { target: null }, { target: NaN }, { deadline: '' }, { deadline: '2026-12-22' }, { cut: NaN }].map((m) => at(m)), ['name', 'target', 'target', 'deadline', 'deadline', 'cut']);
  assert.equal(at({ deadline: '2026-12-01' }, [{ ...heist, deadline: '2026-12-01' }]), null, 'it was there already');
  assert.equal(at({ steps: [{ id: 's9', title: '', estimate: 5 }] }), 's9.title');
  assert.equal(at({ steps: [{ id: 's9', title: 'Book', estimate: NaN }] }), 's9.estimate');
});

test('no page has another page’s settings in it', () => {
  const read = (name) => readFileSync(new URL(`../js/settings-${name}.js`, import.meta.url), 'utf8');
  const saves = { me: /setMine\(name/, cash: /setMine\('costs'/, heists: /noteHeist\(/, map: /setRouteKey\(/, radio: /setStations\(/, safehouse: /setChoices\(/, looks: /setImage\(/, connection: /[^.\w]connect\(/ };
  for (const page of Object.keys(saves)) {
    for (const [owner, pattern] of Object.entries(saves)) assert.equal(pattern.test(read(page)), owner === page, `${page} and what ${owner} saves`);
  }
});

/* ---------- The menu ---------- */

const NOW = { live: true, problem: null, syncedAt: 1, name: 'Robin', home: 'x', office: 'x', job: 'x', lost: null, costs: [{ amount: 100 }, { amount: 149.5 }], heist, hasRouteKey: true, spotify: 'connected', stations: 7, keepDays: 30, storage: '4.2 MB', bodies: 5, skies: 4, hasName: true };
const says = (id, more = {}) => { const { text, isWrong } = summaryOf(id, { ...NOW, ...more }); return `${isWrong ? '! ' : ''}${text}`; };

test('the summaries of the menu', () => {
  assert.deepEqual(['me', 'cash', 'heists', 'map', 'radio', 'safehouse', 'looks', 'connection'].map((id) => says(id)), [
    'Robin · home, office, job', '2 monthly payments · 250 kr', 'The Rome Job · 1 prep step', 'Routes ready', 'Spotify connected · 7 stations', 'Tapes kept 30 days · 4.2 MB', '5 bodies · 4 skylines · name', 'Script and key working']);
  assert.equal(says('me', { name: '', home: '', office: '', job: '' }), 'Player One · no addresses yet');
  assert.equal(says('cash', { costs: [] }), 'No monthly payments');
  assert.equal(says('heists', { heist: null }), 'Nothing planned');
  assert.equal(says('looks', { bodies: 1, skies: 0, hasName: false }), '1 body');
  assert.equal(says('looks', { bodies: 0, skies: 0, hasName: false }), 'Drawings, no images yet');
  assert.equal(says('connection', { live: false, problem: 'key' }), 'Playing the demo');
});

test('what needs attention', () => {
  assert.equal(says('me', { lost: 'Office' }), '! Office address not found');
  assert.equal(says('map', { hasRouteKey: false }), '! Needs a key');
  assert.deepEqual(['reconnect', 'disconnected', 'never'].map((spotify) => says('radio', { spotify })), ['! Connect Spotify again', '! Spotify disconnected', '! Spotify not connected']);
  assert.equal(says('connection', { problem: 'key' }), '! The key doesn’t work');
  assert.match(says('connection', { oldKey: '2026-12-24' }), /^! Your old key stops Thu 24 Dec/);
});

test('what the menu knows, from what is saved', () => {
  setMine('name', 'Robin');
  setMine('costs', JSON.stringify([{ id: 'a', name: 'Bike', amount: 149, day: 1 }]));
  const now = menuNow({ syncing: true });
  assert.equal(summaryOf('me', now).text, 'Robin · no addresses yet');
  assert.equal(summaryOf('cash', now).text, '1 monthly payment · 149 kr');
  assert.equal(summaryOf('radio', now).isWrong, true);
  assert.equal(syncedShort(now), 'Syncing…');
  assert.equal(syncedShort({ live: true, syncedAt: Date.now() }), 'Synced just now');
  assert.equal(syncedShort({ live: false }), 'Demo');
});

test('in the demo, CASH shows the demo’s payments and can’t save them', () => {
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'demo' }));
  assert.doesNotMatch(cash.view().value, /<input/);
  assert.match(cash.view().value, /Connect my own game/);
  assert.equal(cash.state(null), '');
  assert.equal(connection.button().isAlways, true, 'back to my own game with the same address');
});

/* ---------- Stations ---------- */

test('stations: moving, dragging and swapping', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
  const ids = (l) => l.map((s) => s.id).join('');
  assert.deepEqual([radio.moveDown(list, 'a'), radio.moveDown(list, 'c'), radio.moveDown(list, 'x'), radio.moveTo(list, 'a', 2), radio.moveTo(list, 'c', 0), radio.moveTo(list, 'b', 9), radio.moveTo(list, 'x', 0)].map(ids), ['bac', 'abc', 'abc', 'bca', 'cab', 'acb', 'abc']);
  const swapped = radio.swapStation(list, 'b', { id: 'd', uri: 'u', name: 'Slow Sunday', image: null, total: 3 });
  assert.deepEqual([ids(swapped), swapped[1].name, swapped[1].total], ['adc', 'SLOW SUNDAY', 3]);
  assert.equal(radio.swapStation(list, 'b', { id: 'c', name: 'c' }), list, 'never the same one twice');
});

test('searching my playlists', () => {
  const all = ['Café del Test', 'Slow Sunday', 'Sunday Run'].map((name, i) => ({ id: `p${i}`, name }));
  const names = (typed, stations = []) => playlistsFor(all, stations, typed).map((p) => p.id).join();
  assert.deepEqual([names(''), names('cafe'), names('SUN'), names('run sun'), names('x'), names('sun', [{ id: 'p1' }])], ['p0,p1,p2', 'p0', 'p1,p2', 'p2', '', 'p2']);
});
