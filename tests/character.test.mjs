// Tests for js/character.js: from what happened each day to the five stats.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, advice, collect, dayOf, mealSlot, movesDone, sleepScore, startOf, stats, streakLevel } from '../js/character.js';
import { STAGES } from '../js/config.js';

const MONDAY = '2026-12-14';
// `week` says what happened on each day from Monday: "g" gym, "m" meal, "s" clock in, "w" other work,
// "p" plan, "T" trip, "F" day off
const KINDS = { g: 'gym', m: 'meal', s: 'shift', w: 'work', p: 'plans' };
function daysOf(weeks, from = MONDAY) {
  const days = {};
  weeks.flatMap((week) => week.split(' ')).forEach((text, i) => {
    const facts = {};
    for (const c of text) {
      if (KINDS[c]) facts[KINDS[c]] = (facts[KINDS[c]] || 0) + 1;
      if (c === 'm') facts.meals = ['breakfast', 'lunch', 'dinner'].slice(0, facts.meal);
      if (c === 'T') facts.off = 'trip';
      if (c === 'F') facts.off = 'free';
    }
    days[addDays(from, i)] = facts;
  });
  return days;
}
const after = (weeks, { extra = 0, ...more } = {}) => {
  const today = addDays(MONDAY, weeks.length * 7 + extra);
  return stats({ since: MONDAY, days: daysOf(weeks), known: today, today, ...more });
};
const PERFECT = 'g - g - g g -';
const NOTHING = '- - - - - - -';
const times = (n, week) => Array(n).fill(week);

test('a perfect week raises Fitness, and rest days do nothing', () => {
  assert.equal(after([]).fitness, 50);
  assert.equal(after([PERFECT]).fitness, 56);
  assert.equal(after([PERFECT]).streak, 1);
  // During the week nothing goes down, whatever day it is
  for (let i = 0; i < 7; i++) assert.equal(after([], { extra: i }).fitness, 50);
  // More than the goal doesn't count extra, and two on one day are one
  assert.equal(after(['g g g g g g g']).fitness, 56);
  assert.equal(after(['gg gg - - - - -']).fitness, 50 + 3 - 2);
});

test('only a missed goal lowers Fitness, a bit, at the end of the week', () => {
  assert.equal(after([], { extra: 6 }).fitness, 50, 'Sunday');
  assert.equal(after([NOTHING]).fitness, 46, 'Monday');
  assert.equal(after(['g g g - - - -']).fitness, 50 + 4.5 - 1, 'three is still a step up');
  assert.equal(after([PERFECT, 'g g - - - - -']).streak, 0);
});

test('the body changes over weeks', () => {
  const stage = (weeks) => after(weeks).stage;
  assert.deepEqual([0, 1, 2, 4, 5].map((n) => stage(times(n, PERFECT))), ['normal', 'normal', 'fit', 'fit', 'buff']);
  assert.deepEqual([1, 2, 3, 7, 8].map((n) => stage(times(n, NOTHING))), ['normal', 'normal', 'lean', 'lean', 'skinny']);
  assert.equal(after(times(30, PERFECT)).fitness, 100);
  assert.equal(after(times(30, NOTHING)).fitness, 5, 'never zero');
  assert.deepEqual(STAGES.map((s) => s.id), ['skinny', 'lean', 'normal', 'fit', 'buff']);
});

test('counts perfect weeks in a row, this one as soon as it is perfect', () => {
  assert.equal(after(times(3, PERFECT)).streak, 3);
  const days = daysOf([PERFECT, 'g g g g - - -']);
  const on = (today) => stats({ since: MONDAY, days, known: today, today });
  assert.equal(on('2026-12-23').streak, 1, 'Wednesday, three so far');
  assert.equal(on('2026-12-24').streak, 2, 'Thursday, the fourth');
  assert.equal(on('2026-12-28').streak, 2, 'and not counted twice');
  assert.deepEqual([0, 1, 2, 3, 4, 7, 8, 20].map(streakLevel), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('a week with a trip, and the first week, can only help', () => {
  const away = '- - - - T T T';
  assert.equal(after([PERFECT, away]).fitness, 56);
  assert.equal(after([PERFECT, away, PERFECT]).streak, 2, 'the streak waits');
  assert.equal(after(['- - - - - T T']).fitness, 46, 'a weekend away is no reason');
  const s = stats({ since: '2026-12-18', days: {}, known: '2026-12-21', today: '2026-12-21' }); // began on a Friday
  assert.equal(s.fitness, 50);
  // The trip is known before it begins
  const trip = { from: '2026-12-18', to: '2026-12-22' };
  const now = stats({ since: MONDAY, days: {}, known: MONDAY, today: MONDAY, trip });
  assert.ok(now.week.isPaused);
  assert.match(advice(now).fitness, /away/);
});

// "08:30" on that day in Copenhagen
const time = (day, clock) => {
  const [hours, minutes] = clock.split(':').map(Number);
  return new Date(Date.parse(startOf(day)) + (hours * 60 + minutes) * 60000).toISOString();
};
// Energy at `now` on MONDAY, with meals logged at these times
function energyAt(now, meals = [], { day = MONDAY, done = {} } = {}) {
  meals.forEach((clock, i) => { done[`meal-${i}`] = { at: time(day, clock), kind: 'meal', reward: 20 }; });
  return stats({ ...collect({ log: null, done, slept: null, today: day }), today: day, now: time(day, now) });
}

test('a meal is breakfast before 11:00, lunch until 15:00, dinner until 22:00', () => {
  assert.deepEqual(['00:10', '10:59', '11:00', '11:30', '14:59', '15:00', '21:59', '22:00', '23:30'].map((clock) => mealSlot(time(MONDAY, clock))),
    ['breakfast', 'breakfast', 'lunch', 'lunch', 'lunch', 'dinner', 'dinner', null, null]);
  assert.equal(mealSlot(time('2026-07-14', '10:30')), 'breakfast', 'in summer time too');
});

test('all three meals take Energy from 50 to 100 by the evening', () => {
  assert.equal(energyAt('08:00').energy, 50);
  assert.equal(energyAt('09:00', ['08:00']).energy, 50);
  assert.equal(energyAt('12:00', ['08:00']).energy, 50);
  assert.equal(energyAt('13:00', ['08:00', '12:30']).energy, 75);
  const full = energyAt('20:00', ['08:00', '12:30', '19:00']);
  assert.equal(full.energy, 100);
  assert.equal(advice(full).energy, 'All three meals · full tank');
  assert.equal(energyAt('23:59', ['08:00', '12:30', '19:00']).energy, 100, 'and it stays');
});

test('a skipped breakfast is 25 at 11:00, and lunch and dinner bring it to 75', () => {
  assert.equal(energyAt('10:59').energy, 50, 'there is still time');
  const late = energyAt('11:00');
  assert.equal(late.energy, 25);
  assert.equal(advice(late).energy, 'Breakfast skipped · lunch by 15:00');
  assert.equal(energyAt('13:00', ['12:30']).energy, 50);
  assert.equal(energyAt('20:00', ['12:30', '19:00']).energy, 75);
});

test('nothing eaten is 25 for the rest of the day, never lower', () => {
  for (const now of ['11:00', '15:00', '22:00', '23:59']) assert.equal(energyAt(now).energy, 25, now);
  assert.equal(stats({ since: MONDAY, days: {}, today: MONDAY }).energy, 25, 'without a time, the day is over');
});

test('before 11:00 with nothing eaten, Energy is 50', () => {
  const s = energyAt('07:30');
  assert.equal(s.energy, 50);
  assert.equal(s.today.slot, 'breakfast');
  assert.equal(advice(s).energy, 'Breakfast by 11:00 · keeps you at 50');
});

test('a meal after 22:00 does not count', () => {
  const s = energyAt('22:45', ['22:30']);
  assert.equal(s.energy, 25);
  assert.deepEqual(s.today.meals, []);
  assert.equal(s.today.slot, null);
  assert.equal(energyAt('22:45', ['08:00', '22:30']).energy, 50);
});

test('two lunches are one lunch', () => {
  const s = energyAt('14:00', ['12:00', '13:30']);
  assert.equal(s.energy, 50);
  assert.deepEqual(s.today.meals, ['lunch']);
  assert.equal(energyAt('20:00', ['08:00', '12:00', '13:30']).energy, 75);
});

test('a late breakfast at 11:30 counts as lunch', () => {
  const s = energyAt('12:00', ['11:30']);
  assert.deepEqual(s.today.meals, ['lunch']);
  assert.equal(s.energy, 50);
  assert.equal(advice(s).energy, 'Lunch in · dinner from 15:00');
  assert.equal(energyAt('16:00', ['11:30', '12:30']).energy, 50, 'and lunch after it is still the same lunch');
});

test('a new day starts at 50, whatever yesterday was', () => {
  const yesterday = '2026-12-13';
  const done = {
    a: { at: time(yesterday, '08:00'), kind: 'meal' }, b: { at: time(yesterday, '12:00'), kind: 'meal' }, c: { at: time(yesterday, '19:00'), kind: 'meal' },
  };
  assert.equal(energyAt('20:00', [], { day: yesterday, done: { ...done } }).energy, 100);
  assert.equal(energyAt('00:00', [], { done: { ...done } }).energy, 50);
  assert.equal(energyAt('08:00', [], { done: { ...done } }).energy, 50);
  assert.equal(energyAt('00:00').energy, 50, 'and after a day of nothing');
  // Weeks of meals or of nothing in the script's log change nothing
  assert.equal(after(times(4, 'mmm mmm mmm mmm mmm mmm mmm')).energy, 25);
  assert.equal(after(times(4, NOTHING)).energy, 25);
  const morning = (weeks) => stats({ since: MONDAY, days: daysOf(weeks), known: addDays(MONDAY, 28), today: addDays(MONDAY, 28), now: time(addDays(MONDAY, 28), '09:00') }).energy;
  assert.equal(morning(times(4, 'mmm mmm mmm mmm mmm mmm mmm')), 50);
  assert.equal(morning(times(4, NOTHING)), 50);
  // A time from yesterday is the start of today, one from tomorrow its end
  assert.equal(stats({ since: MONDAY, days: {}, today: MONDAY, now: time('2026-12-13', '20:00') }).energy, 50);
  assert.equal(stats({ since: MONDAY, days: {}, today: MONDAY, now: time('2026-12-15', '08:00') }).energy, 25);
  assert.equal(after(times(4, NOTHING)).fitness, after(times(4, 'mmm mmm mmm mmm mmm mmm mmm')).fitness, 'the body has nothing to do with it');
});

test('the Energy line explains the day', () => {
  const line = (now, meals) => advice(energyAt(now, meals)).energy;
  assert.equal(line('09:00', ['08:00']), 'Breakfast in · lunch from 11:00');
  assert.equal(line('12:00', ['08:00']), 'Breakfast in · lunch by 15:00');
  assert.equal(line('16:00', ['08:00', '12:00']), 'Breakfast and lunch in · dinner by 22:00');
  assert.equal(line('16:00', []), 'Nothing yet · dinner by 22:00');
  assert.equal(line('20:00', ['19:00']), 'Dinner in · 1 of 3 today');
  assert.equal(line('23:00', ['12:00', '19:00']), '2 of 3 meals · kitchen’s closed');
  assert.equal(line('23:00', []), 'Kitchen’s closed · back to 50 tomorrow');
  for (const now of ['06:00', '11:00', '13:00', '16:00', '21:00', '22:00', '23:30']) {
    for (const meals of [[], ['08:00'], ['12:00'], ['18:00'], ['08:00', '18:00'], ['08:00', '12:00', '18:00']]) {
      assert.doesNotMatch(line(now, meals), /undefined|null|NaN|missed|failed|bad|should/i);
    }
  }
});

test('Hustle follows the working days, but not the days off', () => {
  assert.equal(after(['s s s s s - -']).hustle, 60);
  assert.equal(after([NOTHING]).hustle, 45);
  assert.equal(after(['T T F F F - -']).hustle, 50);
  assert.equal(after(['w w w w w - -']).hustle, 55, 'other work is work too');
  assert.equal(after([], { extra: 1 }).hustle, 49, 'one missed day is a small dip');
  assert.equal(after([]).hustle, 50, 'and today is not over yet');
  assert.equal(after(times(30, NOTHING)).hustle, 5);
  // Offline for days: those could have been a trip
  assert.equal(stats({ since: MONDAY, days: {}, known: MONDAY, today: '2026-12-18' }).hustle, 49);
});

test('Respect rises with every plan, and waits two weeks before it drifts', () => {
  assert.equal(after(['p - - - - - -']).respect, 56);
  assert.equal(after(['p - - - - - -', NOTHING], { extra: 1 }).respect, 56, 'two weeks is fine');
  assert.equal(after(['p - - - - - -', NOTHING], { extra: 3 }).respect, 55);
  assert.equal(after(times(40, NOTHING)).respect, 5);
});

test('seven to nine hours of sleep is the sweet spot', () => {
  assert.deepEqual([7, 8, 9].map(sleepScore), [100, 100, 100]);
  assert.deepEqual([1, 4.5, 5.5, 6.5, 20].map(sleepScore), [20, 35, 50, 72, 60]);
  const s = stats({ since: MONDAY, days: { [MONDAY]: { sleep: 7.4 } }, today: MONDAY });
  assert.equal(s.sleep, 100);
  assert.equal(advice(s).sleep, '7h 24m from Health · aim\u00a07–9h');
  assert.equal(advice({ ...s, hours: 7 }, { isTapped: true }).sleep, '7h, by tap · aim\u00a07–9h');
  assert.equal(advice(after([])).sleep, 'How’d you sleep?');
  const recorded = stats({ since: MONDAY, days: { [MONDAY]: { sleep: 7.5, sleepBy: 'rec' } }, today: MONDAY });
  assert.equal(advice(recorded).sleep, '7h 30m from the safehouse · aim\u00a07–9h');
  assert.equal(advice({ ...recorded, sleepBy: 'tap' }).sleep, '7h 30m, by tap · aim\u00a07–9h', 'tapped in another browser');
  // A recorded night on this phone, not sent yet, is the safehouse's too
  const here = collect({ log: null, done: {}, slept: { day: MONDAY, hours: 6.2, from: 'rec', unsent: true }, today: MONDAY });
  assert.deepEqual(here.days[MONDAY], { sleep: 6.2, sleepBy: 'rec' });
  const sent = collect({ log: { since: MONDAY, date: MONDAY, days: { [MONDAY]: { sleep: 6.2, sleepBy: 'rec' } } }, done: {}, slept: null, today: MONDAY });
  assert.deepEqual(sent.days[MONDAY], { sleep: 6.2, sleepBy: 'rec' });
  assert.equal(after([]).sleep, null, 'not known is not bad');
});

test('the lines say what helps, and never blame', () => {
  assert.equal(advice(after(['g - g'])).fitness, 'Gym this week: 0/4');
  const thursday = addDays(MONDAY, 3);
  assert.equal(advice(stats({ since: MONDAY, days: daysOf(['g - g g']), known: thursday, today: thursday })).fitness, 'Gym this week: 3/4');
  for (const week of [PERFECT, NOTHING, 'mp s w F T g m']) {
    for (let extra = 0; extra < 40; extra++) {
      const lines = Object.values(advice(after([week], { extra })));
      assert.equal(lines.length, 5);
      for (const line of lines) assert.doesNotMatch(line, /undefined|null|NaN|missed|failed|bad|should/i);
    }
  }
});

test('counts the moves of today', () => {
  const on = (facts) => movesDone(stats({ since: MONDAY, days: daysOf([facts]), known: MONDAY, today: MONDAY }));
  assert.deepEqual(['-', 'g', 'mm', 'gms', 'gmsp', 'w'].map(on), [0, 1, 1, 3, 4, 0]);
  assert.equal(movesDone(stats({ since: MONDAY, days: { [MONDAY]: { gym: 1, meal: 1, meals: ['lunch'], shift: 1, plans: 1, sleep: 4 } }, today: MONDAY })), 5);
  assert.equal(movesDone(after(['- - - - - - gmsp'])), 0, 'yesterday is over');
});

test('puts the script and this browser together, without counting anything twice', () => {
  const at = (day, time = '10:00') => `${day}T${time}:00.000Z`;
  const log = { since: '2026-12-10', date: MONDAY, days: { '2026-12-11': { gym: 1, sleep: 8 }, [MONDAY]: { gym: 1, meal: 2, off: 'trip', sleep: 6 } } };
  const done = {
    a: { at: at('2026-12-11'), kind: 'gym' },           // the script has counted it
    b: { at: at(MONDAY), kind: 'gym' },
    c: { at: at('2026-12-14', '23:30'), kind: 'meal' }, // Tuesday in Copenhagen
    d: { at: at(MONDAY), reward: 150 },                 // a bill
    'meal-2026-12-15-lunch': { at: at('2026-12-15', '11:30'), reward: 20, kind: 'meal' }, // a quick button isn't a mission
    e: { at: at(MONDAY), reward: 0, dropped: true },    // nor a dropped cold case
  };
  assert.deepEqual(collect({ log, done, slept: null, today: '2026-12-15' }), {
    since: '2026-12-10', known: MONDAY,
    days: { '2026-12-11': { gym: 1, sleep: 8 }, [MONDAY]: { gym: 1, missions: 2, off: 'trip', sleep: 6 }, '2026-12-15': { meal: 2, meals: ['breakfast', 'lunch'], missions: 1 } },
  });
  // What I just tapped shows at once. Once it's sent, the script knows better.
  const sleep = (slept) => collect({ log, done: {}, slept, today: MONDAY }).days[MONDAY].sleep;
  assert.equal(sleep({ day: MONDAY, hours: 7.5, unsent: true }), 7.5);
  assert.equal(sleep({ day: MONDAY, hours: 7.5, unsent: false }), 6);
  // Without the new script, everything in this browser counts
  assert.deepEqual(collect({ log: null, done, slept: null, today: '2026-12-15' }).since, '2026-12-11');
  assert.equal(collect({ log: null, done: {}, slept: null, today: MONDAY }).since, MONDAY);
});

test('days begin at midnight in Copenhagen', () => {
  assert.equal(dayOf('2026-12-14T22:59:00Z'), '2026-12-14');
  assert.equal(dayOf('2026-12-14T23:00:00Z'), '2026-12-15');
  assert.equal(dayOf('2026-07-14T22:00:00Z'), '2026-07-15');
  assert.equal(startOf('2026-12-14'), '2026-12-13T23:00:00.000Z');
  assert.equal(startOf('2026-07-14'), '2026-07-13T22:00:00.000Z');
});

test('a payment raises Respect by 3, or by 5 when it was overdue', () => {
  const on = (facts) => stats({ since: MONDAY, days: { [MONDAY]: facts }, known: MONDAY, today: MONDAY }).respect;
  assert.equal(on({ pay: 1 }), 53);
  assert.equal(on({ paylate: 1 }), 55);
  assert.equal(on({ pay: 1, paylate: 2, plans: 1 }), 50 + 3 + 10 + 6);
  // It isn't time with friends, so the quiet days still count
  const later = stats({ since: MONDAY, days: { [MONDAY]: { pay: 1 } }, known: addDays(MONDAY, 20), today: addDays(MONDAY, 20) });
  assert.equal(later.quiet, null);
});
