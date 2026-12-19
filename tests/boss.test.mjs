// Tests for js/boss.js and the boss in js/character.js and js/recap.js. Made-up missions only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beaten, bossDay, bossNow, clock, leftText, pardonOf, record, recordText, weekBosses, whyText } from '../js/boss.js';
import { collect, momentOf, stats } from '../js/character.js';
import { CHARACTER } from '../js/config.js';

const TODAY = '2026-12-14'; // a Monday, in winter: Copenhagen is UTC+1
const at = (time, day = TODAY) => Date.parse(momentOf(day, time));
const iso = (time, day = TODAY) => new Date(at(time, day)).toISOString();
const BOSS = { date: TODAY, id: 'mail-bill', ids: ['mail-bill', 'reminder-bill'], rule: 'overdue', days: 4, status: 'picked' };
const bill = { id: 'mail-bill', ids: ['mail-bill', 'reminder-bill'], title: 'Pay the water bill', category: 'bill', overdue: true, via: null };

test('07:00 and 22:00 are in Copenhagen, also when the clocks change', () => {
  assert.equal(iso('07:00'), '2026-12-14T06:00:00.000Z');
  assert.equal(iso('22:00', '2026-07-01'), '2026-07-01T20:00:00.000Z');
  assert.equal(iso('22:00', '2026-10-25'), '2026-10-25T21:00:00.000Z', 'the day winter time begins');
});

test('the boss of today, and what it is now', () => {
  const now = at('09:00');
  assert.deepEqual(bossNow({ boss: null, done: {}, missions: [bill], now }), { kind: 'none' });
  assert.deepEqual(bossNow({ boss: { ...BOSS, date: '2026-12-13' }, done: {}, missions: [bill], now }), { kind: 'none' }, 'yesterday’s');
  assert.deepEqual(bossNow({ boss: { date: TODAY, id: null }, done: {}, missions: [bill], now }), { kind: 'quiet' });
  assert.equal(bossNow({ boss: BOSS, done: {}, missions: [bill], now }).mission, bill);
  assert.equal(bossNow({ boss: BOSS, done: {}, missions: [{ ...bill, ids: ['reminder-bill'] }], now }).kind, 'active', 'by another id');
  assert.equal(bossNow({ boss: BOSS, done: {}, missions: [], now }).kind, 'gone', 'gone from the list: no other one');
  assert.equal(bossNow({ boss: BOSS, done: {}, missions: [{ ...bill, upcoming: true }], now }).kind, 'gone');
  assert.equal(bossNow({ boss: BOSS, done: {}, missions: [bill], now: at('22:00') }).kind, 'missed');
});

test('beaten before 22:00 by any id, by any route; not after, not dropped, not yesterday', () => {
  const now = at('23:00');
  const done = (id, time, more = {}) => ({ [id]: { at: iso(time), reward: 150, ...more } });
  assert.deepEqual(beaten(BOSS, done('reminder-bill', '13:40', { kind: 'paylate' })), { at: iso('13:40'), kind: 'paylate' });
  assert.equal(bossNow({ boss: BOSS, done: done('mail-bill', '21:59'), missions: [bill], now }).kind, 'beaten');
  assert.equal(bossNow({ boss: BOSS, done: done('mail-bill', '22:00'), missions: [bill], now }).kind, 'missed', 'at 22:00 it is over');
  assert.equal(beaten(BOSS, done('mail-bill', '12:00', { dropped: true })), null);
  assert.equal(beaten(BOSS, { 'mail-bill': { at: iso('12:00', '2026-12-13') } }), null);
  // A payment that cleared by itself is a finished mission like any other, with its kind
  assert.deepEqual(bossDay(BOSS, done('mail-bill', '08:10', { kind: 'pay', reward: 0 })), { date: TODAY, status: 'beaten', kind: 'pay' });
  assert.deepEqual(bossDay(BOSS, {}), { date: TODAY, status: 'picked', kind: null });
  assert.equal(bossDay({ date: TODAY, id: null }, {}), null);
});

test('one star less for the rest of the day it was beaten', () => {
  assert.equal(pardonOf({ kind: 'beaten' }), 1);
  for (const kind of ['none', 'quiet', 'active', 'missed', 'gone']) assert.equal(pardonOf({ kind }), 0, kind);
});

test('+12 Respect instead of what the mission gives, not on top; nothing for a missed one', () => {
  const respectOf = (facts) => stats({ since: TODAY, days: { [TODAY]: facts }, known: TODAY, today: TODAY }).respect;
  const start = CHARACTER.start;
  assert.equal(respectOf({ paylate: 1 }), start + CHARACTER.perLatePay);
  assert.equal(respectOf({ paylate: 1, boss: 'beaten', bossKind: 'paylate' }), start + 12);
  assert.equal(respectOf({ pay: 1, boss: 'beaten', bossKind: 'pay' }), start + 12);
  assert.equal(respectOf({ pay: 2, boss: 'beaten', bossKind: 'pay' }), start + 12 + CHARACTER.perPay, 'the other payment still counts');
  assert.equal(respectOf({ missions: 1, boss: 'beaten' }), start + 12, 'a chore gives 12');
  assert.equal(respectOf({ paylate: 1, boss: 'missed' }), start + CHARACTER.perLatePay, 'missed: the mission’s own, no penalty');
  assert.equal(respectOf({ boss: 'picked' }), start);
});

test('collect puts today’s boss in, from this browser', () => {
  const done = { 'mail-bill': { at: iso('13:40'), reward: 150, kind: 'paylate' } };
  const log = { since: '2026-12-01', date: TODAY, days: { '2026-12-13': { boss: 'beaten' }, [TODAY]: { boss: 'picked' } } };
  const { days } = collect({ log, done, today: TODAY, boss: bossDay(BOSS, done) });
  assert.deepEqual(days[TODAY], { missions: 1, paylate: 1, boss: 'beaten', bossKind: 'paylate' });
  assert.equal(days['2026-12-13'].boss, 'beaten', 'the days before come from the script');
  const s = stats({ ...collect({ log, done, today: TODAY, boss: bossDay(BOSS, done) }), today: TODAY });
  assert.equal(s.respect, CHARACTER.start + 12 + 12);
});

test('bosses down this month, and the streak: a day without one doesn’t break it, a missed one does', () => {
  const days = {
    '2026-11-30': { boss: 'beaten' }, // last month
    '2026-12-07': { boss: 'beaten' },
    '2026-12-08': { boss: 'missed' },
    '2026-12-09': { boss: 'beaten' },
    '2026-12-10': { boss: 'beaten' },
    '2026-12-11': {}, // no boss
    '2026-12-12': { gym: 1 },
    '2026-12-13': { boss: 'beaten' },
  };
  assert.deepEqual(record(days, '2026-12-13'), { down: 4, streak: 3 });
  assert.deepEqual(record({ ...days, [TODAY]: { boss: 'picked' } }, TODAY), { down: 4, streak: 3 }, 'today can still be beaten');
  assert.deepEqual(record({ ...days, [TODAY]: { boss: 'beaten' } }, TODAY), { down: 5, streak: 4 });
  assert.deepEqual(record({ ...days, '2026-12-13': { boss: 'picked' } }, TODAY), { down: 3, streak: 0 }, 'an old one left as picked is missed');
  assert.equal(recordText({ down: 5, streak: 3 }), '5 bosses down this month · 3-day streak');
  assert.equal(recordText({ down: 1, streak: 0 }), '1 boss down this month');
});

test('the week’s bosses for the recap', () => {
  const days = { '2026-12-14': { boss: 'beaten' }, '2026-12-15': { boss: 'missed' }, '2026-12-16': {}, '2026-12-17': { boss: 'beaten' }, '2026-12-21': { boss: 'beaten' } };
  assert.deepEqual(weekBosses(days, '2026-12-14'), { beaten: 2, of: 3 });
  assert.deepEqual(weekBosses({}, '2026-12-14'), { beaten: 0, of: 0 });
});

test('why it is the boss, and the time left', () => {
  assert.equal(whyText(BOSS, bill), 'Overdue 4 days');
  assert.equal(whyText({ ...BOSS, days: 1 }, { ...bill, via: 'WhatsApp · Robin' }), 'Overdue 1 day · WhatsApp · Robin');
  assert.equal(whyText({ ...BOSS, rule: 'deadline', days: 0 }), 'Due today');
  assert.equal(whyText({ ...BOSS, rule: 'deadline', days: 1 }), 'Due tomorrow');
  assert.equal(whyText({ ...BOSS, rule: 'avoided', days: 6 }), 'Waiting 6 days');
  assert.deepEqual(clock(at('07:00')), { gone: 0, left: 900 });
  assert.deepEqual(clock(at('13:30')), { gone: 6.5 / 15, left: 510 });
  assert.equal(clock(at('23:00')).gone, 1);
  assert.equal(leftText(510), '8 h 30 left');
  assert.equal(leftText(480), '8 h left');
  assert.equal(leftText(45), '45 min left');
});
