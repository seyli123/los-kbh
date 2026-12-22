// Tests for js/next.js: which mission is next, and when to leave. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { firstUpcoming, isEarly, kickerOf, leaveAtText, leaveInText, leavingFirst, minutesToLeave, nextMissions, shortTitle } = await import('../js/next.js');
const { wayTo } = await import('../js/ways.js');
const { complete, undo } = await import('../js/store.js');

const now = new Date();
const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12).toLocaleDateString('sv-SE');
const mission = (id, more) => ({ id, ids: [id], title: id, category: 'other', chapter: 'anytime', reward: 100, dueDate: day(0), ...more });
const order = (list, boss) => nextMissions(list, boss).map((m) => m.id);

test('today’s missions by time, then the boss, then the rest', () => {
  const boss = mission('boss', { overdue: true, chapter: 'heat', dueDate: day(-3) });
  const list = [
    mission('photos', { chapter: 'cold', overdue: true, dueDate: day(-30) }), mission('bill', { dueDate: day(2), time: '08:00' }),
    mission('gym', { time: '19:00', chapter: 'evening' }), mission('laundry', { overdue: true, chapter: 'heat', dueDate: day(-5) }), boss,
    mission('dentist', { time: '09:15', chapter: 'morning' }), mission('tomorrow', { upcoming: true, chapter: 'upcoming', time: '07:00', dueDate: day(1) }), mission('milk'),
  ];
  assert.deepEqual(order(list, boss), ['dentist', 'gym', 'boss', 'laundry', 'bill', 'milk', 'photos']);
  assert.deepEqual(order(list), ['dentist', 'gym', 'laundry', 'boss', 'bill', 'milk', 'photos'], 'without a boss, it’s only overdue');
  complete(list[5]);
  assert.equal(order(list, boss)[0], 'gym');
  undo('dentist');
});

test('a boss with a time today stays at its time, once', () => {
  const boss = mission('boss', { time: '12:00', chapter: 'afternoon' });
  assert.deepEqual(order([mission('late', { time: '20:00' }), boss, mission('milk')], boss), ['boss', 'late', 'milk']);
});

test('“Clock in” comes when it can be done, not at 9:00', () => {
  const shift = mission('shift', { time: '09:00', shift: { from: '09:00', to: '17:00' }, chapter: 'morning' });
  assert.deepEqual(order([shift, mission('lunch', { time: '12:30' }), mission('gym', { time: '19:00' })]), ['lunch', 'shift', 'gym']);
});

test('nothing left: the first thing to come, with its day', () => {
  const list = [mission('later', { upcoming: true, chapter: 'upcoming', dueDate: day(3) }), mission('soon', { upcoming: true, chapter: 'upcoming', dueDate: day(1) })];
  assert.deepEqual([nextMissions(list), firstUpcoming(list)], [[], { title: 'soon', day: 'Tomorrow' }]);
  assert.equal(firstUpcoming([]), null);
});

test('when to leave: only today, with a time and a way there', () => {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 0);
  const from = { lat: 55.68, lng: 12.57 };
  const spot = { lat: 55.68 + 1.5 / 111.195, lng: 12.57 }; // 1.5 km, × 1.3 at 15 km/h: 8 min
  const left = (more, where = { from, spot }) => minutesToLeave(mission('m', { time: '14:20', ...more }), { way: wayTo(where), now: at });
  assert.equal(left(), 12);
  assert.equal(left({ time: '14:05' }), -3, 'late already, but it hasn’t begun');
  for (const more of [{ time: null }, { time: '13:59' }, { dueDate: day(1) }, { overdue: true }, { shift: { from: '14:20', to: '17:00' } }]) assert.equal(left(more), null, JSON.stringify(more));
  assert.equal(left({}, { from: null, spot }), null);
  assert.equal(left({}, { from, spot: null }), null);
  assert.equal(left({}, { from, spot: { lat: 57, lng: 10 } }), null, 'too far for the bike');
  assert.equal(left({}, { from: spot, spot }), null, 'I’m there already');
  assert.equal(left({ leave: { fromHome: true } }, { from: null, spot: null }), 20, 'a flight’s time is when to leave home already');
  assert.deepEqual([12, 0, -4, 60, 125, null].map(leaveInText), ['Leave in 12 min', 'Leave now', 'Leave now', 'Leave in 1 h', 'Leave in 2 h 05', null]);
});

test('the one I have to leave for goes first, from half an hour before', () => {
  const list = [mission('dentist', { time: '09:15' }), mission('haircut', { time: '14:20' }), mission('gym', { time: '19:00' })];
  const minutes = { dentist: null, haircut: 30, gym: 200 };
  const first = () => { const { list: sorted, leaving } = leavingFirst(list, (m) => minutes[m.id]); return [sorted.map((m) => m.id).join(' '), leaving?.id]; };
  assert.deepEqual(first(), ['haircut dentist gym', 'haircut']);
  minutes.haircut = -4;
  assert.deepEqual(first(), ['haircut dentist gym', 'haircut'], 'late, but it hasn’t begun');
  minutes.haircut = 31;
  assert.deepEqual(first(), ['dentist haircut gym', undefined]);
});

test('when to leave, as a time', () => {
  const at = new Date(2026, 2, 4, 17, 30);
  assert.deepEqual([18, 0, -3, null].map((n) => leaveAtText(n, at)), ['Leave at 17:48', 'Leave now', 'Leave now', null]);
});

test('the small line on the card', () => {
  const of = (more, options) => kickerOf(mission('m', { area: 'Nørrebro', place: 'A shop', ...more }), options);
  assert.equal(of({ time: '18:00' }, { isFirst: true }), '18:00 · Next');
  assert.equal(of({ time: '19:00' }), '19:00');
  assert.equal(of({}, { isFirst: true }), 'Anytime');
  assert.equal(of({ overdue: true, dueDate: day(-3) }, { isFirst: true }), '3 days overdue');
  assert.equal(of({ time: '12:00' }, { isFirst: true, isBoss: true }), '12:00 · Today’s boss');
  assert.equal(of({ overdue: true, dueDate: day(-3), time: '12:00' }, { isBoss: true }), 'Today’s boss');
  assert.equal(of({ time: '09:00', shift: { from: '09:00', to: '17:00' } }), '09:00–17:00');
});

test('Done is quiet until half an hour before', () => {
  const early = (more, h = 17, min = 0) => isEarly(mission('m', { time: '18:00', ...more }), new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, min));
  assert.deepEqual([early({}), early({}, 17, 29), early({}, 17, 30), early({}, 19)], [true, true, false, false]);
  assert.deepEqual([early({ time: null }), early({ overdue: true, dueDate: day(-1) }), early({ upcoming: true, dueDate: day(1) }, 23)], [false, false, true]);
});

test('on a trip, the small card leaves out the city at the end of the title', () => {
  const trip = { place: 'Orléans', isNow: true };
  const of = (title, on = trip) => shortTitle(title, on);
  assert.deepEqual(['Concert in Orléans', 'Concert in ORLEANS.', 'Dinner in the park in Orléans'].map((t) => of(t)), ['Concert', 'Concert', 'Dinner in the park']);
  for (const same of ['Concert in Lisbon', 'Concert in Orléans with Robin', 'In Orléans', 'Orléans', 'Cousin Orléans']) assert.equal(of(same), same);
  assert.equal(of('Concert in New York', { place: 'New York', isNow: true }), 'Concert');
  assert.equal(of('Concert in Orléans', { ...trip, isNow: false }), 'Concert in Orléans', 'not before the trip');
  assert.equal(of('Concert in Orléans', null), 'Concert in Orléans');
});
