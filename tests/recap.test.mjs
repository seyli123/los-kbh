// Tests for js/recap.js: the weekly recap, "Mission passed". Every name, store and amount here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const {
  continueRecap, dueWeek, endOf, keepRecap, lastRecap, lastWeek, medalOf, noteStars, olderRecap, recapOf, spanOf, starsOf, weekNumber,
} = await import('../js/recap.js');
const { collect } = await import('../js/character.js');

const MONDAY = '2026-12-14';
const SUNDAY = '2026-12-20';
const at = (day, time) => new Date(`${day}T${time}:00+01:00`); // Copenhagen in winter
const ALL = ['breakfast', 'lunch', 'dinner'];
const week = (facts) => Object.fromEntries(facts.map((f, i) => [`2026-12-${14 + i}`, f]));
const byId = (recap) => Object.fromEntries(recap.objectives.map((o) => [o.id, o]));

// A good week: 23 missions, the gym 4 times, three meals on 5 days, 2 plans, 3 payments on time, no stars
const GOOD = week([
  { missions: 4, gym: 1, meals: ALL, pay: 1 },
  { missions: 3, meals: ALL },
  { missions: 5, gym: 1, meals: ALL, plans: 1, pay: 1 },
  { missions: 2, meals: ['lunch', 'dinner'] },
  { missions: 4, gym: 1, meals: ALL, pay: 1 },
  { missions: 3, gym: 1, meals: ['breakfast'], plans: 1 },
  { missions: 2, meals: ALL },
]);

test('a good week is gold, with the value of each row', () => {
  const recap = recapOf({ monday: MONDAY, days: GOOD, week: { start: 2, end: 0, overdue: 0 } });
  assert.equal(recap.medal, 'gold');
  assert.deepEqual([recap.passed, recap.total, recap.number, recap.span], [6, 6, 51, '14 – 20 Dec']);
  assert.deepEqual(recap.objectives.map((o) => [o.id, o.passed, o.value]), [
    ['missions', true, '23 / 20'],
    ['gym', true, '4 / 4'],
    ['meals', true, '5 / 7'],
    ['plans', true, '2 plans'],
    ['payments', true, '3 cleared'],
    ['wanted', true, '★★ → 0'],
  ]);
  assert.equal(recap.respect, 2 * 6 + 3 * 3);
});

test('silver, bronze and no medal', () => {
  assert.deepEqual([0, 1, 2, 3, 6].map((missed) => medalOf(missed).id), ['gold', 'silver', 'bronze', 'none', 'none']);
  assert.equal(medalOf(3).label, 'Tough week');
  const days = (change) => week(Object.values(GOOD).map((f) => ({ ...f, ...change })));
  const medal = (change, end = 0) => recapOf({ monday: MONDAY, days: days(change), week: { start: 0, end, overdue: 0 } });
  assert.deepEqual([medal({}).passed, medal({}).medal], [6, 'gold']);
  assert.deepEqual([medal({ missions: 0 }).passed, medal({ missions: 0 }).medal], [5, 'silver']);
  assert.deepEqual([medal({ missions: 0, gym: 0 }).passed, medal({ missions: 0, gym: 0 }).medal], [4, 'bronze']);
  assert.deepEqual([medal({ missions: 0, gym: 0, plans: 0 }).passed, medal({ missions: 0, gym: 0, plans: 0 }).medal], [3, 'none']);
  const tough = medal({ missions: 0, gym: 0, plans: 0, meals: [] }, 1);
  assert.deepEqual([tough.passed, tough.medal], [1, 'none']);
});

test('a week with a trip has no gym goal', () => {
  const away = week([{ gym: 1 }, {}, {}, {}, { off: 'trip' }, { off: 'trip' }, { off: 'trip' }]);
  const gym = byId(recapOf({ monday: MONDAY, days: away })).gym;
  assert.deepEqual([gym.passed, gym.value], [null, 'Trip'], 'neither passed nor failed');
  // The medal and the total are of the five that count
  const onTrip = (change = {}, end = 0) => recapOf({ monday: MONDAY, days: week(Object.values(GOOD).map((f, i) => ({ ...f, gym: 0, ...(i > 3 && { off: 'trip' }), ...change }))), week: { start: 0, end, overdue: 0 } });
  const results = [onTrip(), onTrip({ missions: 0 }), onTrip({ missions: 0, meals: [] }), onTrip({ missions: 0, meals: [] }, 1)];
  assert.deepEqual(results.map((r) => [r.passed, r.total, r.medal]), [[5, 5, 'gold'], [4, 5, 'silver'], [3, 5, 'bronze'], [2, 5, 'none']]);
  // Two days away isn't enough, and 4 gym days are just 4 gym days
  assert.equal(byId(recapOf({ monday: MONDAY, days: week([{ gym: 1 }, {}, {}, {}, {}, { off: 'trip' }, { off: 'trip' }]) })).gym.passed, false);
  const both = week([{ gym: 1 }, { gym: 1 }, { gym: 1 }, { gym: 1 }, { off: 'trip' }, { off: 'trip' }, { off: 'trip' }]);
  assert.equal(byId(recapOf({ monday: MONDAY, days: both })).gym.value, '4 / 4');
});

test('three meals only count on a day with all three', () => {
  const meals = byId(recapOf({ monday: MONDAY, days: GOOD })).meals;
  assert.equal(meals.value, '5 / 7');
  assert.deepEqual(meals.rows.map((r) => [r.label, r.value, r.passed]).slice(3, 6), [
    ['Thu 17', 'Lunch, dinner', false], ['Fri 18', 'Breakfast, lunch, dinner', true], ['Sat 19', 'Breakfast', false],
  ]);
  const four = week(Object.values(GOOD).map((f, i) => (i === 0 ? { ...f, meals: ['breakfast', 'dinner'] } : f)));
  assert.deepEqual([byId(recapOf({ monday: MONDAY, days: four })).meals.value, byId(recapOf({ monday: MONDAY, days: four })).meals.passed], ['4 / 7', false]);
});

test('an invite I was in on counts as a plan, from the log or from this browser', () => {
  // The script's log has Monday to Saturday; Sunday is still in this browser, with the invite's mission.
  const log = { since: '2026-12-01', date: SUNDAY, days: { [MONDAY]: { plans: 1, missions: 1 } } };
  const done = { 'chat-dinner': { at: at(SUNDAY, '19:30').toISOString(), reward: 250, kind: 'plans' } };
  const { days } = collect({ log, done, slept: null, today: SUNDAY });
  const plans = byId(recapOf({ monday: MONDAY, days })).plans;
  assert.deepEqual([plans.passed, plans.value], [true, '2 plans']);
  assert.deepEqual(plans.rows.map((r) => r.label), ['Mon 14', 'Sun 20']);
  assert.equal(byId(recapOf({ monday: MONDAY, days: week([{ plans: 1 }]) })).plans.value, '1 plan');
});

test('a payment paid late, or still overdue on Sunday at 20:00, fails it', () => {
  const late = week([{ pay: 1 }, { paylate: 1 }]);
  const payments = byId(recapOf({ monday: MONDAY, days: late, week: { overdue: 0 } })).payments;
  assert.deepEqual([payments.passed, payments.value], [false, '1 overdue']);
  const left = byId(recapOf({ monday: MONDAY, days: week([{ pay: 2 }]), week: { overdue: 1 } })).payments;
  assert.deepEqual([left.passed, left.value], [false, '1 overdue']);
  // Without the script's Sunday, what is overdue now
  assert.equal(byId(recapOf({ monday: MONDAY, days: week([{ pay: 2 }]), overdueNow: 2 })).payments.value, '2 overdue');
  assert.equal(byId(recapOf({ monday: MONDAY, days: week([{ pay: 2 }]) })).payments.value, '2 cleared');
});

test('the wanted level from when the week began to Sunday at 20:00', () => {
  const wanted = (more) => byId(recapOf({ monday: MONDAY, days: {}, ...more })).wanted;
  assert.deepEqual([wanted({ week: { start: 2, end: 0 } }).value, wanted({ week: { start: 2, end: 0 } }).passed], ['★★ → 0', true]);
  assert.deepEqual([wanted({ week: { start: 0, end: 3 } }).value, wanted({ week: { start: 0, end: 3 } }).passed], ['0 → ★★★', false]);
  assert.deepEqual([wanted({ week: { start: 0, end: 0 } }).value, wanted({ week: { start: 0, end: 0 } }).passed], ['Clean', true]);
  // Without Sunday: now. Without the start: only now.
  assert.equal(wanted({ week: { start: 1 }, starsNow: 2 }).value, '★ → ★★');
  assert.equal(wanted({ starsNow: 0 }).value, '0');
  // This browser saw it, but the script knows better
  noteStars(at(MONDAY, '08:00'), 3, 0);
  noteStars(at('2026-12-16', '12:00'), 1, 0);
  noteStars(at(SUNDAY, '20:05'), 1, 1);
  noteStars(at(SUNDAY, '21:00'), 0, 0);
  assert.deepEqual(starsOf(MONDAY, null), { start: 3, end: 1, overdue: 1 });
  assert.deepEqual(starsOf(MONDAY, { [MONDAY]: { start: 2, end: 0, overdue: 0 } }), { start: 2, end: 0, overdue: 0 });
});

test('what I spent, and the Respect I gained', () => {
  const entries = [
    { id: 'a', at: at('2026-12-13', '23:00').toISOString(), kind: 'buy', amount: 999, name: 'Sunday before' },
    { id: 'b', at: at(MONDAY, '00:10').toISOString(), kind: 'buy', amount: 86, name: 'Bakery' },
    { id: 'c', at: at('2026-12-16', '12:00').toISOString(), kind: 'buy', amount: 1249, name: 'Bike shop' },
    { id: 'd', at: at('2026-12-16', '12:00').toISOString(), kind: 'clear', amount: 1249, name: 'Bike shop', late: false }, // the purchase paid it
    { id: 'e', at: at('2026-12-17', '09:00').toISOString(), kind: 'clear', amount: 600, name: 'Power', charge: true, late: true },
    { id: 'f', at: at('2026-12-18', '09:00').toISOString(), kind: 'buy', amount: 50, name: 'Undone', undone: true },
    { id: 'g', at: at(SUNDAY, '21:00').toISOString(), kind: 'paid', amount: 210, name: 'Pay back Robin' },
    { id: 'h', at: at('2026-12-21', '00:30').toISOString(), kind: 'buy', amount: 40, name: 'Monday after' },
    { id: 'i', at: at('2026-12-15', '09:00').toISOString(), kind: 'salary', amount: 20000 },
  ];
  const recap = recapOf({ monday: MONDAY, days: week([{ pay: 1 }, {}, { paylate: 1 }]), entries });
  assert.equal(recap.spent, 86 + 1249 + 600 + 210);
  assert.deepEqual(recap.spending.map((s) => s.label), ['Bakery', 'Bike shop', 'Power', 'Pay back Robin']);
  assert.deepEqual(byId(recap).payments.rows.slice(0, 3).map((r) => [r.label, r.passed]), [['Bike shop', true], ['Power', false], ['Pay back Robin', true]]);
  assert.equal(recap.respect, 3 + 5);
});

test('best week this month, only with a medal and more than the weeks before', () => {
  const past = [{ monday: '2026-11-30', passed: 3 }, { monday: '2026-12-07', passed: 4 }, { monday: '2026-11-23', passed: 6 }];
  const gold = { monday: MONDAY, days: GOOD, week: { start: 0, end: 0, overdue: 0 } };
  assert.equal(recapOf({ ...gold, past }).isBest, true, 'November’s 6 is another month');
  assert.equal(recapOf({ ...gold, past: [...past, { monday: '2026-12-07', passed: 6 }].slice(1) }).isBest, false);
  assert.equal(recapOf({ ...gold, past: [] }).isBest, false, 'the first week of a month has nothing to beat');
  // A perfect week with a trip is better than one with something missed, but not than a perfect one of six
  const trip = { ...gold, days: week(Object.values(GOOD).map((f, i) => ({ ...f, gym: 0, ...(i > 3 && { off: 'trip' }) }))) };
  assert.deepEqual([5, 6].map((passed) => recapOf({ ...trip, past: [{ monday: '2026-12-07', passed, total: 6 }] }).isBest), [true, false]);
  const tough = recapOf({ monday: MONDAY, days: {}, week: { end: 2 }, past: [{ monday: '2026-12-07', passed: 0 }] });
  assert.equal(tough.isBest, false);
});

test('the week is over on Sunday at 20:00 in Copenhagen', () => {
  assert.equal(endOf(MONDAY), '2026-12-20T19:00:00.000Z');
  assert.equal(endOf('2026-07-06'), '2026-07-12T18:00:00.000Z', 'summer time');
  assert.equal(endOf('2026-10-19'), '2026-10-25T19:00:00.000Z', 'the clocks go back that Sunday');
  assert.equal(lastWeek(at(SUNDAY, '19:59')), '2026-12-07');
  assert.equal(lastWeek(at(SUNDAY, '20:00')), MONDAY);
  assert.equal(lastWeek(at('2026-12-22', '08:00')), MONDAY);
  assert.deepEqual([weekNumber('2026-12-28'), weekNumber('2027-01-04'), weekNumber('2020-12-28')], [53, 1, 53]);
  assert.equal(spanOf('2026-12-28'), '28 Dec – 3 Jan');
});

test('shows once after Sunday at 20:00, also when I first open the app on Tuesday, and never twice', () => {
  saved.clear();
  assert.equal(dueWeek(at(MONDAY, '12:00')), null, 'the very first time, nothing');
  assert.equal(dueWeek(at('2026-12-16', '12:00')), null, 'nor the week that was over before it');
  assert.equal(dueWeek(at(SUNDAY, '19:59')), null);
  assert.equal(dueWeek(at(SUNDAY, '20:00')), MONDAY);
  // Shown, but closed without CONTINUE: it comes back
  keepRecap(recapOf({ monday: MONDAY, days: GOOD, now: at(SUNDAY, '20:00') }));
  assert.equal(dueWeek(at(SUNDAY, '22:00')), MONDAY);
  continueRecap(MONDAY);
  assert.equal(dueWeek(at(SUNDAY, '22:00')), null);
  assert.equal(dueWeek(at('2026-12-23', '09:00')), null, 'never a week twice');
  assert.equal(lastRecap().monday, MONDAY);
  // I didn't open the app that Sunday: on Tuesday it's that week, once
  assert.equal(dueWeek(at('2026-12-29', '08:00')), '2026-12-21');
  keepRecap(recapOf({ monday: '2026-12-21', days: {}, now: at('2026-12-29', '08:00') }));
  continueRecap('2026-12-21');
  assert.equal(dueWeek(at('2026-12-30', '08:00')), null);
  assert.deepEqual(JSON.parse(saved.get('missions.recaps.demo.v1')).list.map((r) => [r.monday, r.continued]), [[MONDAY, true], ['2026-12-21', true]]);
});

test('a recap that was saved before keeps its medal and its rows, also when it comes back', () => {
  saved.clear();
  const old = { monday: MONDAY, number: 51, span: '14 – 20 Dec', passed: 5, total: 6, medal: 'gold', isBest: false, objectives: [{ id: 'gym', label: 'Hit the gym 4 times', passed: true, value: 'Trip', rows: [] }, { id: 'wanted', label: 'Lose the wanted level', passed: true, value: '0 → 0', rows: [] }], respect: 9, spent: 100, spending: [], at: at(SUNDAY, '20:00').toISOString() };
  saved.set('missions.recaps.demo.v1', JSON.stringify({ since: at(MONDAY, '08:00').toISOString(), list: [old] }));
  assert.equal(dueWeek(at('2026-12-21', '08:00')), MONDAY, 'not continued yet');
  assert.deepEqual(olderRecap(MONDAY), old);
  continueRecap(MONDAY);
  keepRecap(recapOf({ monday: '2026-12-21', days: {} }));
  assert.deepEqual(JSON.parse(saved.get('missions.recaps.demo.v1')).list[0], { ...old, continued: true });
  assert.equal(olderRecap('2026-12-21'), null, 'a new one is worked out again until CONTINUE, as before');
});

test('the bosses are a line under the objectives, not a seventh one, and their Respect counts once', () => {
  const plain = recapOf({ monday: MONDAY, days: GOOD, week: { start: 0, end: 0, overdue: 0 } });
  const withBosses = { ...GOOD };
  withBosses['2026-12-14'] = { ...GOOD['2026-12-14'], boss: 'beaten', bossKind: 'pay' }; // its payment gives 12, not 3 + 12
  withBosses['2026-12-15'] = { ...GOOD['2026-12-15'], boss: 'beaten' };
  withBosses['2026-12-16'] = { ...GOOD['2026-12-16'], boss: 'missed' };
  const recap = recapOf({ monday: MONDAY, days: withBosses, week: { start: 0, end: 0, overdue: 0 } });
  assert.equal(recap.objectives.length, 6);
  assert.equal(recap.passed, plain.passed);
  assert.deepEqual(recap.bosses, { beaten: 2, of: 3 });
  assert.equal(recap.respect, plain.respect - 3 + 12 + 12);
  assert.deepEqual(plain.bosses, { beaten: 0, of: 0 });
});
