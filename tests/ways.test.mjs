// Tests for js/ways.js: how I get around, how long that takes and when to leave. Made-up places. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { chooseWay, forgetWays, longWay, shortWay, wayForMission, wayForTrip, wayTo } = await import('../js/ways.js');
const { forgetRoutes, getRoute } = await import('../js/routes.js');
const { setRouteKey } = await import('../js/routing.js');
const { leaveText, loadMissions, tripAt } = await import('../js/missions.js');
const { leaveAtText, minutesToLeave } = await import('../js/next.js');
const { dayOf, addDays } = await import('../js/character.js');

const today = dayOf(new Date());
const LYON = { place: 'Lyon', from: addDays(today, -1), to: addDays(today, 3) };
const FROM = { lat: 45.76, lng: 4.83 };
const north = (km, from = FROM) => ({ lat: from.lat + km / 1.3 / 111.195, lng: from.lng }); // km over the streets
const live = (cache = {}, places = {}, home = null) => {
  saved.clear();
  const set = (key, value) => saved.set(key, JSON.stringify(value));
  set('missions.settings.v1', { mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'made-up' });
  set('missions.cache.v1', { trips: [], missions: [], upcoming: [], ...cache });
  set('missions.places.v1', places);
  if (home) set('missions.home.v1', { address: home });
};
const CITY = { '\nlyon': { lat: 45.76, lng: 4.84, box: [45.7, 45.81, 4.77, 4.9], country: 'FR' } };

test('at home it’s my bike, and on foot when it’s close', () => {
  live();
  const at = (km, more) => longWay(wayTo({ from: FROM, spot: north(km), ...more }));
  assert.deepEqual([at(4), at(0.34), at(0)], ['4 km · 16 min by bike', '340 m · 4 min on foot', 'You’re here']);
  assert.equal(at(30), '30 km away', 'too far for a bike');
  assert.equal(at(4, { isRide: true }), '4 km · about 20 min by metro and bus', 'to a train');
  assert.equal(wayTo({ from: null, spot: FROM }).mode, 'bike');
  assert.equal(wayTo({ from: FROM, spot: null }), null);
});

test('on a trip: walk under 2 km and a car above it, until I say', () => {
  live();
  const at = (km, more) => wayTo({ from: FROM, spot: north(km), ids: ['a'], trip: LYON, ...more });
  assert.deepEqual([1.9, 2.1, 4].map((km) => at(km).mode), ['walk', 'car', 'car']);
  assert.equal(longWay(at(4)), '4 km · 8 min by car');
  assert.equal(wayTo({ from: null, spot: FROM, trip: LYON }).mode, null, 'nobody knows how far it is');
  assert.equal(wayForTrip(LYON), null);

  chooseWay('transit', { ids: ['a'], trip: LYON });
  assert.deepEqual([wayForTrip(LYON), at(4).mode, at(1.9).mode, at(0.3).mode], ['transit', 'transit', 'transit', 'walk']);
  assert.equal(wayForTrip({ ...LYON, to: addDays(today, 5) }), 'transit', 'a longer trip is the same one');
  assert.equal(wayForTrip({ ...LYON, from: addDays(today, 40) }), null, 'the next time, it asks again');
  assert.equal(wayTo({ from: FROM, spot: north(4) }).mode, 'bike', 'at home nothing changed');
});

test('one mission can have its own way, until I choose for the whole trip', () => {
  live();
  const mode = (ids) => wayTo({ from: FROM, spot: north(4), ids, trip: LYON }).mode;
  chooseWay('walk', { ids: ['a', 'old'], trip: LYON });
  chooseWay('car', { ids: ['a', 'old'] });
  assert.deepEqual([mode(['a']), mode(['new', 'a']), mode(['b'])], ['car', 'car', 'walk'], 'also under its other id');
  chooseWay('transit', { ids: ['new', 'a'], trip: LYON });
  assert.deepEqual([mode(['a']), mode(['b']), wayForMission(['a'])], ['transit', 'transit', null]);
  chooseWay('bike', { ids: ['c'] });
  assert.equal(wayTo({ from: FROM, spot: north(0.3), ids: ['c'] }).mode, 'bike', 'also close by, because I said so');
  saved.set('missions.ways.v1', JSON.stringify({ missions: { a: 'constructor' } }));
  assert.equal(wayForMission(['a']), null);
  forgetWays();
  assert.equal(saved.has('missions.ways.v1'), false);
});

test('when to leave: 5 minutes to park a car, 10 extra for metro and bus', () => {
  live();
  const now = new Date(); now.setHours(12, 0, 0, 0);
  const at = (mode, more) => {
    const way = wayTo({ from: FROM, spot: north(4), mode, ...more });
    return [shortWay(way), leaveAtText(minutesToLeave({ time: '14:00', dueDate: today }, { way, now }), now)];
  };
  assert.deepEqual(at('bike'), ['16 min by bike', 'Leave at 13:44']);
  assert.deepEqual(at('walk'), ['48 min on foot', 'Leave at 13:12']);
  assert.deepEqual(at('car'), ['8 min by car', 'Leave at 13:47']);
  assert.deepEqual(at('transit'), ['about 20 min by metro and bus', 'Leave at 13:30']);
  assert.equal(shortWay(wayTo({ from: FROM, spot: north(4), mode: 'transit' }), { isBrief: true }), 'about 20 min by metro', 'on the small card');
  assert.equal(at('transit', { isFlight: true })[1], 'Leave at 13:40', 'a flight has 2 hours of room already');
  assert.deepEqual([shortWay(wayTo({ from: FROM, spot: north(100), mode: 'car' })), shortWay(wayTo({ from: FROM, spot: north(400), mode: 'car' }))], ['1 h 37 by car', '400 km away']);
});

test('a real route counts instead of the estimate, for that way of going', async () => {
  live();
  setRouteKey('made-up-key-for-tests');
  forgetRoutes();
  const spot = north(4);
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ features: [{
    geometry: { type: 'LineString', coordinates: [[FROM.lng, FROM.lat], [spot.lng, spot.lat]] }, properties: { summary: { distance: 5230, duration: 840 }, segments: [{ steps: [] }] },
  }] }) });
  const way = (mode, from = FROM) => wayTo({ from, spot, mode });
  assert.equal(longWay(way('car')), '4 km · 8 min by car');
  await getRoute('car', FROM, spot);
  assert.deepEqual([longWay(way('car')), way('car').leave], ['5.2 km · 14 min by car', 19]);
  assert.equal(longWay(way('bike')), '4 km · 16 min by bike');
  assert.equal(longWay(way('car', north(1))), '3 km · 6 min by car', 'I’m somewhere else now');
  forgetRoutes();
});

test('which trip a place is on: not one at home on the day I leave', () => {
  live({ trips: [LYON] }, CITY);
  assert.equal(tripAt(FROM, today).place, 'Lyon');
  assert.equal(tripAt(FROM, addDays(today, -6)).place, 'Lyon', 'overdue, so it’s for today');
  assert.equal(tripAt(FROM).place, 'Lyon', 'without a day');
  assert.equal(tripAt(FROM, addDays(today, 9)), null);
  assert.equal(tripAt({ lat: 55.69, lng: 12.55 }, today), null, 'Copenhagen');
  live({ trips: [LYON] });
  assert.equal(tripAt(FROM, today).place, 'Lyon', 'nobody knows yet where the city is');
});

test('a flight: by metro or train as before, or the way I chose for it', () => {
  const home = { lat: 55.69, lng: 12.55 };
  const flight = { id: 'f', title: 'Flight to Rome', category: 'travel', chapter: 'afternoon', time: '14:30', dueDate: today, source: 'calendar', ...north(9.75, home), travel: { mode: 'flight', departs: true } };
  live({ missions: [flight] }, { 'eksempelvej 1': home }, 'Eksempelvej 1');
  const text = () => leaveText(loadMissions()[0]);
  assert.equal(text(), 'Leave home by 11:55');
  chooseWay('car', { ids: ['f'] });
  assert.equal(text(), 'Leave home by 12:05', '20 minutes, and 5 to park');
  chooseWay('walk', { ids: ['f'] });
  assert.equal(text(), 'Leave home by 11:55', 'too far to walk');
});
