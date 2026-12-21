// Tests for the wanted level: heatOf in js/missions.js, and js/wanted.js. All missions are made up.
// That the script gives the same stars is in code.test.mjs. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { MAX_STARS } = await import('../js/config.js');
const { heatOf, wantedLevel } = await import('../js/missions.js');
const { countText, hasLights, heat, isBustedDue, nextText, reasonText, waitingText } = await import('../js/wanted.js');
const { complete, undo } = await import('../js/store.js');
const { bossNow, pardonOf } = await import('../js/boss.js');

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-14T10:00:00') });
const ago = (n) => { const d = new Date(2026, 11, 14 - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// `days` past its date: a chore from a reminder, or a payment from an email
const chore = (days, more) => ({ id: `chore-${days}`, title: 'Clean the kitchen', category: 'home', source: 'reminder', dueDate: ago(days), overdue: days > 0, cold: days > 14, reward: 0, ...more });
const bill = (days, more) => ({ ...chore(days), id: `bill-${days}`, title: 'Pay the phone bill', category: 'bill', source: 'email', payment: true, cold: false, cost: '650 kr', ...more });
const debt = (days, more) => bill(days, { id: `debt-${days}`, title: 'Settle your Musik debt', category: 'debt', ...more });
const stars = (m) => heatOf(m).stars;

test('a payment past its date is 1 star, a debt 2, and one more from 7 days on', () => {
  assert.deepEqual([0, 1, 6, 7, 30].map((days) => stars(bill(days))), [0, 1, 1, 2, 2]);
  assert.deepEqual([0, 1, 6, 7, 30].map((days) => stars(debt(days))), [0, 2, 2, 3, 3]);
  assert.equal(stars(bill(2, { category: 'subscription' })), 1);
  assert.equal(stars(chore(2, { category: 'subscription' })), 1, 'also from a reminder');
  assert.equal(stars(bill(2, { category: 'bike' })), 1, 'a failed payment for the bike');
});

test('a chore is 1 star after 8 days, and never 2', () => {
  assert.deepEqual([1, 7, 8, 14].map((days) => stars(chore(days))), [0, 0, 1, 1]);
  // The day I wrote it down doesn't matter
  assert.equal(stars(chore(1, { since: ago(60) })), 0);
  assert.equal(stars(chore(-3, { since: ago(60) })), 0);
});

test('a chore without a date has no deadline, so it never gives a star', () => {
  for (const n of [7, 8, 60]) {
    const undated = chore(0, { dueDate: null, since: ago(n) });
    assert.deepEqual(heatOf(undated), { stars: 0, why: null, days: 0, nextIn: null }, `${n} days old`);
    assert.deepEqual(heat([undated]), { list: [], waiting: null, nextIn: null, total: 0 });
  }
});

test('a cold case gives nothing, unless it is a debt', () => {
  assert.equal(stars(chore(20)), 0);
  assert.equal(stars(bill(20, { cold: true, source: 'reminder' })), 0);
  assert.equal(stars(debt(20, { cold: true, source: 'reminder' })), 3);
  assert.equal(heatOf(chore(20)).nextIn, null);
});

test('plans, meals, the gym, shifts and appointments never count', () => {
  for (const category of ['plans', 'meal', 'gym']) assert.deepEqual(heatOf(chore(9, { category })), { stars: 0, why: null, days: 0, nextIn: null }, category);
  assert.equal(stars(chore(9, { category: 'work', shift: { from: '09:00', to: '17:00' } })), 0);
  assert.equal(stars(chore(9, { category: 'health', source: 'calendar' })), 0);
  // A step of a heist is a chore, so only one with a date
  assert.equal(stars(chore(0, { source: 'heist', heist: 'The Rome Job', dueDate: null, since: ago(40) })), 0);
  assert.equal(stars(chore(8, { source: 'heist', heist: 'The Rome Job' })), 1);
  // A boss that wasn't beaten is only its own mission: nothing on top
  const missed = bossNow({ boss: { date: '2026-12-14', id: 'bill-2', ids: ['bill-2'] }, done: {}, missions: [bill(2)], now: Date.parse('2026-12-14T21:30:00Z'), today: '2026-12-14' });
  assert.deepEqual([missed.kind, pardonOf(missed), wantedLevel([bill(2)])], ['missed', 0, 1]);
});

test('never more than 5, and clearing one takes its stars off at once', () => {
  assert.equal(wantedLevel([debt(8), debt(9), bill(1)]), MAX_STARS);
  const missions = [debt(1), bill(8), chore(8)];
  assert.equal(wantedLevel(missions), 5);
  complete(missions[0]);
  assert.equal(wantedLevel(missions), 3);
  assert.ok(!heat(missions).list.some((h) => h.mission.category === 'debt'));
  undo(missions[0].id);
  assert.equal(wantedLevel(missions), 5);
  assert.equal(wantedLevel([bill(-2, { upcoming: true })]), 0);
});

test('a beaten boss takes one more star off that day', () => {
  const missions = [bill(8), chore(8), chore(9)];
  complete(missions[0]);
  const state = bossNow({ boss: { date: '2026-12-14', id: 'bill-8', ids: ['bill-8'] }, done: { 'bill-8': { at: '2026-12-14T09:00:00.000Z' } }, missions, today: '2026-12-14' });
  assert.equal(Math.max(0, wantedLevel(missions) - pardonOf(state)), 1); // 4, minus its own 2, minus 1
  undo('bill-8');
});

test('when the next star comes', () => {
  assert.deepEqual([1, 6, 7].map((days) => heatOf(bill(days)).nextIn), [6, 1, null]);
  assert.deepEqual([1, 7, 8].map((days) => heatOf(chore(days)).nextIn), [7, 1, null]);
  // One that isn't late yet: the day after its date
  assert.deepEqual([heatOf(bill(0)).nextIn, heatOf(bill(-2)).nextIn, heatOf(chore(-2)).nextIn], [1, 3, 10]);
  // A renewal from an email is over after its date, so it never gets one
  assert.equal(heatOf(bill(-2, { category: 'subscription', payment: false })).nextIn, null);
  assert.equal(heat([bill(3), chore(6), bill(8)]).nextIn, 2);
  assert.equal(heat([bill(8), chore(9)]).nextIn, null);
  assert.deepEqual([[1, 3], [4, 4], [null, 3]].map(([nextIn, total]) => nextText({ nextIn, total })), ['Next star in 1 day', 'Next star in 4 days', null]);
  assert.deepEqual([5, 7].map((total) => nextText({ nextIn: 1, total })), [null, null], 'no room for a sixth star');
});

test('why, for the screens: the most stars first, then the longest', () => {
  const { list, waiting, total } = heat([chore(8), bill(9), chore(7), chore(3, { id: 'later' }), debt(2), chore(20)]);
  assert.deepEqual(list.map((h) => [h.mission.id, h.stars, h.why]), [['bill-9', 2, 'overdue'], ['debt-2', 2, 'debt'], ['chore-8', 1, 'ignored']]);
  assert.equal(total, 5);
  assert.deepEqual(list.map(reasonText), ['Overdue 9 days · 650 kr', 'Debt collection · counts double · next star in 5 days', 'Ignored 8 days']);
  assert.equal(reasonText({ mission: debt(9), ...heatOf(debt(9)) }), 'Debt collection · counts double · 9 days late');
  assert.equal(reasonText({ mission: bill(6), ...heatOf(bill(6)) }), 'Overdue 6 days · 650 kr · next star in 1 day');
  assert.equal(waiting.mission.id, 'chore-7');
  assert.equal(waitingText(waiting), 'Ignored 7 days → no star yet, 1 more day');
  assert.equal(heat([chore(0)]).waiting, null, 'today’s chore is not ignored');
});

test('the line above them doesn’t promise a star that stays', () => {
  assert.equal(countText(heat([debt(1), bill(1), chore(8)])), '3 things have the cops looking for you. Clear one to lose a star.');
  assert.equal(countText(heat([debt(8)])), '1 thing has the cops looking for you. Clear it to lose a star.');
  assert.equal(countText(heat([debt(8), debt(9), bill(1)])), '3 things have the cops looking for you. That’s 7 stars’ worth, and 5 is the most.');
});

test('the lights and the card from 3 stars, and BUSTED once a day at 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(hasLights), [false, false, false, true, true, true]);
  assert.equal(isBustedDue(5, null, '2026-12-14'), true);
  assert.equal(isBustedDue(5, '2026-12-14', '2026-12-14'), false);
  assert.equal(isBustedDue(5, '2026-12-14', '2026-12-15'), true);
  for (const level of [0, 3, 4]) assert.equal(isBustedDue(level, null, '2026-12-14'), false);
});
