// Tests for js/gps.js: a trip on made-up streets, with a made-up openrouteservice. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { GPS } = await import('../js/config.js');
const { bearingOf, createTrip, farText, forgetTrip, measured, nearestOn, nextTurn, onTheWay, pointAt, turnText, unfinishedTrip } = await import('../js/gps.js');
const { DEMO_ROUTES } = await import('../js/demo-route.js');

// A grid in metres, x to the east and y to the north
const LAT = 55.7;
const LNG = 12.5;
const M = 111320;
const spot = (x, y) => ({ lat: LAT + y / M, lng: LNG + x / (M * Math.cos((LAT * Math.PI) / 180)) });
const line = (...points) => points.map(([x, y]) => { const { lat, lng } = spot(x, y); return [lng, lat]; });
const at = (x, y, more) => ({ ...spot(x, y), accuracy: 8, heading: null, ...more });
// 500 m east on Hatgade, left, 500 m north on Lampevej: 1 km in 240 s
const ROUTE = { mode: 'bike', meters: 1000, seconds: 240, line: line([0, 0], [250, 0], [500, 0], [500, 250], [500, 500]), steps: [{ type: 11, at: 0, name: 'Hatgade' }, { type: 0, at: 2, name: 'Lampevej' }, { type: 10, at: 4, name: '' }] };
const DETOUR = { ...ROUTE, seconds: 300, line: line([250, 100], [500, 100], [500, 500]), steps: [{ type: 11, at: 0, name: '' }, { type: 0, at: 1, name: 'Lampevej' }, { type: 10, at: 2, name: '' }] };
const TO = { name: 'Musikbox', ...spot(500, 500), area: '' };
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

function ride({ to = TO, route = ROUTE, answer = () => DETOUR, missions = [], ...more } = {}) {
  const r = { asked: [], arrived: [], draws: 0, routes: 0, time: 1_000_000, missions, done: [] };
  r.trip = createTrip({
    to, mode: 'bike', route, now: () => r.time, onChange: () => { r.draws += 1; }, onRoute: () => { r.routes += 1; }, onArrive: (id) => { r.arrived.push(id); if (id) r.done.push(id); },
    ask: async (mode, from, goal, options) => { r.asked.push({ mode, from, goal, ...options }); return answer(options); },
    places: (me) => r.missions.filter((m) => !r.done.includes(m.id)).map((mission) => ({ mission, isThere: Math.hypot((mission.lat - me.lat) * M, (mission.lng - me.lng) * M * Math.cos((LAT * Math.PI) / 180)) <= 100 })), ...more,
  });
  r.go = async (x, y, options, seconds = 1) => { r.time += seconds * 1000; r.trip.fix(at(x, y, options)); await settle(); };
  return r;
}
const near = (a, b, by = 2) => assert.ok(Math.abs(a - b) <= by, `${a} isn’t about ${b}`);

test('where I am on the route, and which step is next', async () => {
  const r = ride();
  const seen = async (x, y) => { await r.go(x, y); const { type, name, meters } = r.trip.next(); return [type, name, Math.round(meters / 10) * 10]; };
  assert.deepEqual(await seen(0, 0), [0, 'Lampevej', 500]);
  assert.deepEqual(await seen(300, 8), [0, 'Lampevej', 200], 'beside the line');
  assert.deepEqual(await seen(482, 2), [0, 'Lampevej', 20]);
  assert.deepEqual(await seen(499, 3), [10, '', 500], 'I’m taking it');
  assert.deepEqual(await seen(497, 200), [10, '', 300]);
  near(r.trip.metersLeft(), 300);
  near(r.trip.secondsLeft(), 72);
});

test('a street I ride twice: there first, then back', () => {
  const route = measured({ line: line([0, 0], [300, 0], [0, 0]), steps: [] });
  near(nearestOn(route, at(100, 0), 90).along, 100);
  near(nearestOn(route, at(295, 0), 290).along, 295);
  near(nearestOn(route, at(290, 0), 300).along, 310);
  near(nearestOn(route, at(100, 5), 480).along, 500);
});

test('the direction: from the iPhone while I move, from how I moved, and the last one when I stand still', async () => {
  const r = ride();
  await r.go(0, 0);
  near(r.trip.bearing, 90, 1); // along the route, before I move
  await r.go(5, 0, { heading: 80 });
  assert.equal(r.trip.bearing, 80);
  await r.go(5, 2);
  assert.equal(r.trip.bearing, 80);
  await r.go(5, 30);
  near(r.trip.bearing, 0, 1);
  near(bearingOf([12.5, 55.7], [12.4, 55.7]), 270, 1);
});

test('off route: more than 40 m, for 3 good positions in a row', async () => {
  const r = ride();
  await r.go(200, 0);
  await r.go(250, 38);
  for (const y of [45, 60]) await r.go(250, y);
  assert.equal(r.asked.length, 0, 'two');
  await r.go(250, 20); // back on it: it starts again
  for (const y of [45, 60]) await r.go(250, y);
  assert.equal(r.asked.length, 0);
  await r.go(250, 900, { accuracy: 80 }); // doesn't count
  assert.equal(r.asked.length, 0);
  await r.go(250, 100);
  assert.equal(r.asked.length, 1);
  assert.deepEqual([r.asked[0].mode, r.asked[0].isNew, r.asked[0].goal, r.routes], ['bike', true, TO, 1]);
  near(r.trip.along, 0);
  assert.deepEqual(r.trip.next().name, 'Lampevej');
});

test('a new route at most once every 15 seconds, also when it fails', async () => {
  const r = ride({ answer: () => { throw Object.assign(new Error('offline'), { code: 'offline' }); } });
  for (let i = 0; i < 14; i++) await r.go(250, 100); // the 3rd one asks
  assert.equal(r.asked.length, 1);
  assert.equal(r.trip.problem, 'offline');
  assert.equal(r.trip.route.line, ROUTE.line, 'the old line stays');
  for (let i = 0; i < 4; i++) await r.go(250, 100);
  assert.equal(r.asked.length, 2);
  await r.go(260, 0); // found it again by myself
  assert.equal(r.trip.problem, null);
});

test('positions that aren’t exact are ignored, and it says so after a few', async () => {
  const r = ride();
  await r.go(100, 0);
  for (let i = 0; i < 2; i++) await r.go(400, 400, { accuracy: GPS.accuracyM + 1 });
  assert.equal(r.trip.isWeak, false);
  await r.go(400, 400, { accuracy: 500 });
  near(r.trip.along, 100);
  assert.equal(r.trip.isWeak, true);
  await r.go(110, 0);
  assert.equal(r.trip.isWeak, false);
});

const parcel = { id: 'parcel', title: 'Grab the parcel', ...spot(200, 300) };
const VIA = { ...ROUTE, seconds: 400, line: line([0, 0], [200, 0], [200, 300], [500, 300], [500, 500]), steps: [{ type: 11, at: 0, name: '' }, { type: 0, at: 1, name: 'Parcelgade' }, { type: 10, at: 2, name: '', isStop: true }, { type: 1, at: 2, name: '' }, { type: 10, at: 4, name: '' }] };

test('a mission within 400 m of the rest of the route, one request, and Add stop', async () => {
  const far = { id: 'far', title: 'Far away', ...spot(-600, 0) };
  const r = ride({ missions: [far, parcel], answer: ({ via }) => (via ? VIA : DETOUR) });
  await r.go(0, 0);
  assert.deepEqual([r.trip.stop.mission.id, r.trip.stop.minutes], ['parcel', 3]);
  for (let x = 5; x < 60; x += 5) await r.go(x, 0);
  assert.equal(r.asked.length, 1, 'only one request for it');
  r.trip.addStop();
  assert.equal(r.asked.length, 1, 'and none for adding it');
  assert.deepEqual([r.trip.stop, r.trip.via.id, r.trip.next().name], [null, 'parcel', 'Parcelgade']);
  near(r.trip.along, 55);
  await r.go(200, 100);
  assert.deepEqual(turnText(r.trip.next(), { place: 'Musikbox', stop: r.trip.via.title }).text, 'Stop: Grab the parcel');
  await r.go(200, 210); // within 100 m
  assert.deepEqual([r.arrived, r.trip.via, r.trip.isOver], [['parcel'], null, false]);
  await r.go(200, 240);
  assert.deepEqual([r.trip.next().type, r.trip.next().isStop], [1, undefined], 'the stop is done');
  await r.go(260, 300);
  await r.go(500, 480);
  assert.deepEqual([r.arrived, r.trip.isOver], [['parcel', null], true]);
});

test('off route with a stop keeps the stop, and a skipped one doesn’t come back', async () => {
  const r = ride({ missions: [parcel], answer: ({ via }) => (via ? VIA : DETOUR) });
  await r.go(0, 0);
  r.trip.addStop();
  for (const y of [-60, -70, -80]) await r.go(20, y);
  assert.equal(r.asked.at(-1).via.id, 'parcel');

  const s = ride({ missions: [parcel] });
  await s.go(0, 0);
  s.trip.skipStop();
  for (let x = 10; x < 100; x += 10) await s.go(x, 0);
  assert.deepEqual([s.trip.stop, s.asked.length], [null, 1]);
});

test('a stop that is behind me, the place I’m going to, or a request that failed isn’t offered', async () => {
  const route = measured(ROUTE);
  const places = [{ mission: { id: 'start', ...spot(-350, 0) } }];
  assert.equal(onTheWay(route, 0, places).mission.id, 'start');
  assert.equal(onTheWay(route, 200, places), null);
  assert.equal(onTheWay(route, 1000, places), null, 'nothing left');
  const r = ride({ missions: [parcel], to: { ...TO, missionId: 'parcel' } });
  await r.go(0, 0);
  assert.equal(r.asked.length, 0);
  const s = ride({ missions: [parcel], answer: () => { throw new Error('no'); } });
  for (let x = 0; x < 50; x += 10) await s.go(x, 0);
  assert.deepEqual([s.trip.stop, s.asked.length, s.trip.problem], [null, 1, null]);
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, title: 'x', ...spot(100 + i, 150) }));
  const t = ride({ missions: many, answer: () => VIA });
  for (let x = 0; x < 90; x += 3) { await t.go(x, 0); t.trip.skipStop(); }
  assert.equal(t.asked.length, GPS.mostStops);
});

test('arriving: a mission within 100 m, a searched place within 40 m, and riding past another one does nothing', async () => {
  const goal = { id: 'haircut', title: 'Haircut', ...spot(500, 500) };
  const past = { id: 'milk', title: 'Milk', ...spot(300, 20) };
  const r = ride({ to: { ...TO, missionId: 'haircut' }, missions: [goal, past], answer: () => VIA });
  for (const x of [0, 250, 300, 350]) await r.go(x, 0);
  assert.deepEqual(r.arrived, []);
  await r.go(500, 390);
  assert.equal(r.trip.isOver, false);
  await r.go(500, 420);
  assert.deepEqual([r.arrived, r.trip.isOver], [['haircut'], true]);
  await r.go(500, 490);
  assert.deepEqual(r.arrived, ['haircut'], 'once');

  const s = ride();
  await s.go(500, 420);
  assert.deepEqual(s.arrived, []);
  await s.go(500, 465);
  assert.deepEqual([s.arrived, s.trip.isOver], [[null], true]);
  assert.equal(unfinishedTrip(s.time), null);
});

test('after iOS closed the app, the same trip goes on where it was', async () => {
  const r = ride({ missions: [parcel], answer: () => VIA });
  await r.go(0, 0);
  r.trip.addStop();
  await r.go(100, 0, {}, 30);
  const kept = unfinishedTrip(r.time + 60000);
  assert.deepEqual([kept.to.name, kept.mode, kept.via.id, kept.route.line.length], ['Musikbox', 'bike', 'parcel', 5]);
  near(kept.along, 100);
  const again = ride({ ...kept, missions: [parcel] });
  await again.go(120, 0);
  assert.deepEqual([again.trip.next().name, again.trip.via.title], ['Parcelgade', 'Grab the parcel']);
  again.trip.end();
  assert.equal(unfinishedTrip(r.time), null, 'not after END');

  const old = ride();
  await old.go(0, 0);
  assert.equal(unfinishedTrip(old.time + GPS.keepMinutes * 60000), null, 'not hours later');
  assert.equal(saved.has('missions.ride.v1'), false);
  saved.set('missions.ride.v1', '{"at":1e15}');
  assert.equal(unfinishedTrip(), null);
  forgetTrip();
});

test('END stops everything: a route that comes later is ignored', async () => {
  let answer;
  const r = ride({ answer: () => new Promise((resolve) => { answer = resolve; }) });
  for (let i = 0; i < 3; i++) await r.go(250, 100);
  assert.equal(r.trip.isAsking, true);
  r.trip.end();
  assert.ok(r.asked[0].signal.aborted);
  answer(DETOUR);
  await settle();
  await r.go(250, 100);
  assert.deepEqual([r.routes, saved.has('missions.ride.v1')], [0, false]);
});

test('the words at the top', () => {
  assert.deepEqual([3, 14, 44, 96, 212, 960, 1430, 12400].map(farText), ['Now', 'Now', '40 m', '100 m', '200 m', '950 m', '1.4 km', '12 km']);
  const text = (step, names) => { const t = turnText({ name: '', ...step }, names); return `${t.icon}${t.isMirrored ? '<' : ''} ${t.text}`; };
  assert.deepEqual([{ type: 0, name: 'Hatgade' }, { type: 1 }, { type: 7, exit: 2, name: 'Hatgade' }, { type: 99, name: 'Hatgade' }, { type: 12 }, { type: 10 }].map((s) => text(s, { place: 'Musikbox' })),
    ['turn-right< Left on Hatgade', 'turn-right Right', 'turn-roundabout Roundabout, exit 2 on Hatgade', 'turn-straight Straight on Hatgade', 'turn-slight< Keep left', 'flag Musikbox']);
});

test('a simulated ride of the demo’s route: every turn in order, never off route, and there at the end', async () => {
  const [bike] = [DEMO_ROUTES.bike].map((r) => ({ ...r, mode: 'bike', steps: r.steps.map(([type, i, name]) => ({ type, at: i, name })) }));
  const whole = measured(bike);
  near(whole.total, bike.meters, 15);
  const [lng, lat] = bike.line.at(-1);
  const r = ride({ route: bike, to: { name: 'Haircut', lat, lng } });
  const turns = [];
  for (let along = 0; along <= whole.total && !r.trip.isOver; along += 4) {
    r.time += 1000;
    r.trip.fix({ ...pointAt(whole, along), accuracy: 5 });
    const { name, type } = r.trip.next();
    if (turns.at(-1) !== `${type} ${name}`) turns.push(`${type} ${name}`);
  }
  assert.deepEqual(turns, bike.steps.slice(1).map((s) => `${s.type} ${s.name}`));
  assert.deepEqual([r.arrived, r.asked.length, r.trip.bearing !== null], [[null], 0, true]);
  assert.equal(nextTurn(whole, whole.total).meters, 0);
});

test('nothing goes on after END, and opening screens wait during a ride', () => {
  const read = (file) => readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8');
  const code = read('gps-screen.js');
  assert.doesNotMatch(code, /setInterval\(|requestAnimationFrame/);
  const end = code.slice(code.indexOf('export function endGps'), code.indexOf('function arrive'));
  for (const part of ['trip.end()', 'stopDemo()', 'wake?.release()', 'endRide()', 'hooks.ended()']) assert.ok(end.includes(part), part);
  const app = read('app.js');
  assert.match(app.slice(app.indexOf('const isClear'), app.indexOf('const isFree')), /!isRiding\(\)/);
  assert.match(app, /id: 'payday'[\s\S]{0,250}!isRiding\(\)/);
});
