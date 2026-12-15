// Tests for js/character.js: from what happened each day to the five stats.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, advice, collect, dayOf, movesDone, sleepScore, startOf, stats, streakLevel } from '../js/character.js';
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

test('meals raise Energy, and skipping them never takes it below the middle', () => {
  assert.equal(after([], {}).energy, 50);
  assert.equal(after(times(4, NOTHING)).energy, 50);
  const today = (meals) => stats({ since: MONDAY, days: daysOf([meals]), known: MONDAY, today: MONDAY }).energy;
  assert.deepEqual(['m', 'mm', 'mmm', 'mmmmm'].map(today), [55, 60, 65, 65]);
  const well = after(times(2, 'mm mm mm mm mm mm mm')).energy;
  assert.ok(well > 90 && well <= 100);
  const later = [1, 2, 3].map((extra) => after(times(2, 'mm mm mm mm mm mm mm'), { extra }).energy);
  assert.ok(well > later[0] && later[0] > later[1] && later[2] > 50, 'slowly back to the middle');
  assert.equal(after(times(4, NOTHING)).fitness, after(times(4, 'mm mm mm mm mm mm mm')).fitness, 'the body has nothing to do with it');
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
  assert.equal(movesDone(stats({ since: MONDAY, days: { [MONDAY]: { gym: 1, meal: 1, shift: 1, plans: 1, sleep: 4 } }, today: MONDAY })), 5);
  assert.equal(movesDone(after(['- - - - - - gmsp'])), 0, 'yesterday is over');
});

test('puts the script and this browser together, without counting anything twice', () => {
  const at = (day, time = '10:00') => `${day}T${time}:00.000Z`;
  const log = { since: '2026-12-10', date: MONDAY, days: { '2026-12-11': { gym: 1, sleep: 8 }, [MONDAY]: { gym: 1, meal: 2, off: 'trip', sleep: 6 } } };
  const done = {
    a: { at: at('2026-12-11'), kind: 'gym' },           // the script has counted it
    b: { at: at(MONDAY), kind: 'gym' },
    c: { at: at('2026-12-14', '23:30'), kind: 'meal' }, // Tuesday in Copenhagen
    d: { at: at(MONDAY) },                              // a bill
  };
  assert.deepEqual(collect({ log, done, slept: null, today: '2026-12-15' }), {
    since: '2026-12-10', known: MONDAY,
    days: { '2026-12-11': { gym: 1, sleep: 8 }, [MONDAY]: { gym: 1, off: 'trip', sleep: 6 }, '2026-12-15': { meal: 1 } },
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
