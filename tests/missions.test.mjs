// Tests for js/missions.js. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
const { CATEGORIES } = await import('../js/config.js');
const { icon } = await import('../js/icons.js');
const {
  byChapter, countLeft, countdown, dayLabel, homeLookup, homeSpot, inSafehouse, isWanted, loadMissions, wantedLevel, whenWhere,
} = await import('../js/missions.js');
const { complete, drop, openGame } = await import('../js/store.js');

const overdue = (id, category) => ({ id, category, overdue: true, reward: 100 });

test('an overdue debt counts double, up to 5 stars', () => {
  assert.equal(wantedLevel([overdue('a', 'home')]), 1);
  assert.equal(wantedLevel([overdue('a', 'home'), overdue('b', 'debt')]), 3);
  assert.equal(wantedLevel([{ ...overdue('b', 'debt'), overdue: false }]), 0);
  assert.equal(wantedLevel(['b', 'c', 'd'].map((id) => overdue(id, 'debt'))), 5);
  complete(overdue('b', 'debt'));
  assert.equal(wantedLevel([overdue('a', 'home'), overdue('b', 'debt')]), 1);
});

test('every category has its own label, colour and icon', () => {
  for (const [name, category] of Object.entries(CATEGORIES)) {
    assert.ok(category.label && category.color && category.reward >= 150, name);
    if (category.icon !== 'star') assert.notEqual(icon(category.icon), icon('star'), `${name} has no icon`);
  }
});

/* ---------- Real missions, as the last sync left them ---------- */

const HOME = 'Eksempelvej 1, 3. tv, 1000 København K'; // made up
const mission = (id, more) => ({ id, aliases: [], title: id, category: 'other', chapter: 'anytime', time: null, place: null, address: null, reward: null, overdue: false, dueDate: null, ...more });
const synced = (missions, upcoming = [], home = HOME) => {
  saved.clear();
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'x', key: 'y' }));
  saved.set('missions.cache.v1', JSON.stringify({ at: 0, missions, upcoming }));
  if (home) saved.set('missions.home.v1', JSON.stringify({ address: home }));
  openGame('live');
};
const on = (day, work) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(`${day}T10:00:00`) });
  try { return work(); } finally { mock.timers.reset(); }
};
const titles = (list) => list.map((m) => m.title);

test('missions without a location are in the safehouse', () => {
  synced([
    mission('bill', { category: 'bill', dueDate: '2026-12-16' }),
    mission('online', { place: 'Online', time: '10:00', chapter: 'morning' }),
    mission('debt', { category: 'debt', overdue: true, dueDate: '2026-12-10' }),
    mission('plan', { category: 'plans' }),
    mission('haircut', { category: 'barber', address: 'Eksempelgade 2, 1000 København K', place: 'Salon' }),
  ], [mission('drinks', { category: 'plans', dueDate: '2026-12-18', time: '20:00' })]);
  on('2026-12-14', () => {
    const missions = loadMissions();
    const find = (title) => missions.find((m) => m.title === title);
    assert.equal(whenWhere(find('bill')), 'Due Wed 16 Dec · At home');
    assert.equal(whenWhere(find('online')), '10:00 · Online');
    assert.equal(whenWhere(find('plan')), 'Any time today · No place yet');
    assert.equal(find('haircut').atHome, false, 'nobody knows the address yet, but it is not at home');
    assert.deepEqual(titles(inSafehouse(missions)), ['debt', 'online', 'bill', 'plan', 'drinks'], 'overdue first, upcoming last');
    assert.equal(countLeft(missions), 5);
    complete(find('debt'));
    assert.deepEqual(titles(inSafehouse(loadMissions())), ['online', 'bill', 'plan', 'drinks']);
  });
});

test('the safehouse is where the home address is found, without the floor', () => {
  synced([], [], '');
  assert.equal(homeLookup(), null);
  assert.equal(homeSpot(), null);
  synced([]);
  assert.equal(homeLookup(), 'Eksempelvej 1, 1000 København K');
  assert.equal(homeSpot(), null);
  saved.set('missions.places.v1', JSON.stringify({ 'eksempelvej 1, 1000 københavn k': { lat: 55.6, lng: 12.5, area: 'Indre By' } }));
  assert.equal(homeSpot().lat, 55.6);
});

test('an upcoming plan counts down, and becomes a normal mission on its day', () => {
  // Synced once; the phone is offline after that.
  synced([], [mission('dinner', { category: 'plans', time: '18:30', chapter: 'evening', dueDate: '2026-12-25', area: 'Amager' })]);
  const see = (day) => on(day, () => {
    const [m] = loadMissions();
    if (!m) return null;
    return [byChapter([m])[0].id, m.upcoming ? `${dayLabel(m)} | ${countdown(m)}` : 'normal', whenWhere(m), countLeft([m])];
  });
  assert.deepEqual(see('2026-12-18'), ['upcoming', '25 Dec | In 7 days · Fri 25 Dec', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-21'), ['upcoming', 'Fri | In 4 days · Fri 25 Dec', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-24'), ['upcoming', 'Fri | Tomorrow · Fri 25 Dec', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-25'), ['evening', 'normal', '18:30 · Amager', 1]);
  assert.equal(see('2026-12-26'), null);
});

test('the upcoming chapter is the last one, in order of date', () => {
  synced([mission('today')], [
    mission('later', { dueDate: '2026-12-19', time: '09:00' }), mission('evening', { dueDate: '2026-12-16', time: '20:00' }),
    mission('morning', { dueDate: '2026-12-16', time: '08:00' }),
  ]);
  const chapters = on('2026-12-14', () => byChapter(loadMissions()));
  assert.deepEqual(chapters.map((c) => [c.id, titles(c.missions).join()]), [['anytime', 'today'], ['upcoming', 'morning,evening,later']]);
});

test('cold cases come last, raise no stars unless it is a debt, and disappear when dropped', () => {
  const old = { overdue: true, cold: true, chapter: 'cold', dueDate: '2026-11-01' };
  synced([mission('photos', old), mission('debt', { ...old, category: 'debt' }), mission('kitchen', { overdue: true, dueDate: '2026-12-10' })],
    [mission('drinks', { category: 'plans', dueDate: '2026-12-18' })]);
  on('2026-12-14', () => {
    const missions = loadMissions();
    assert.deepEqual(byChapter(missions).map((c) => [c.id, titles(c.missions).join()]), [['heat', 'kitchen'], ['upcoming', 'drinks'], ['cold', 'photos,debt']]);
    assert.equal(wantedLevel(missions), 3);
    assert.deepEqual(titles(missions.filter(isWanted)), ['debt', 'kitchen']);
    drop('photos');
    assert.deepEqual(titles(loadMissions()), ['debt', 'kitchen', 'drinks']);
  });
});

test('the demo has a safehouse and something upcoming too', () => {
  saved.clear();
  openGame('demo');
  const missions = loadMissions();
  assert.ok(homeSpot());
  assert.ok(inSafehouse(missions).some((m) => m.overdue) && inSafehouse(missions).some((m) => m.upcoming));
  assert.equal(wantedLevel(missions), 2);
});
