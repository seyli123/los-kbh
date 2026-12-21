// Tests for js/coming.js, "Free after bills". Every name and amount here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeAfterBills } from '../js/coming.js';
import { overview } from '../js/money.js';

const PAYDAYS = ['2026-12-23', '2027-01-25', '2027-02-25'];
const SALARY = { id: 'money-pay', kind: 'salary', amount: 10000, at: '2026-12-23T08:00:00.000Z', from: '2026-12-23' };
const HEIST = { id: 'rome0001', name: 'The Rome Job', target: 9000, deadline: '2027-06-01', cut: 1000, autoCut: true, autoSince: '2026-12-01', started: '2026-12-01', steps: [] };
const COSTS = [{ id: 'music1', name: 'Musikbox', amount: 99, day: 8, since: '2026-12-01' }, { id: 'phone1', name: 'Phone', amount: 149, day: 28, since: '2026-12-01' }, { id: 'robin1', name: 'Pay back Robin', amount: 500, day: null, since: '2026-12-23' }];
function look(more = [], { today = '2026-12-24', costs = COSTS, heist = null, start = SALARY, paydays = PAYDAYS } = {}) {
  const entries = [start, ...more].filter(Boolean).sort((a, b) => a.at.localeCompare(b.at));
  const wallet = overview({ entries, costs, paydays }, today);
  return { ...wallet, ...freeAfterBills({ wallet, entries, costs, heist, today }) };
}
const ids = (w) => w.coming.map((p) => p.id);
const fix = (id, day, amount, more) => ({ id: `fix-${id}-${day.slice(0, 7)}`, kind: 'fix', amount, at: `${day}T00:00:00.000Z`, ...more });

test('only what falls before the next payday, and never what is off already', () => {
  const w = look();
  assert.deepEqual(ids(w), ['fix-phone1-2026-12', 'fix-music1-2027-01', 'pay-robin1-2027-01-25']);
  assert.deepEqual([w.spendable, w.free, w.daysLeft, w.perDay, w.short], [10000, 9252, 32, 289, 0]);
  const phone = fix('phone1', '2026-12-28', 149);
  assert.deepEqual([look([phone], { today: '2026-12-28' }).spendable, look([phone], { today: '2026-12-28' }).free], [9851, 9252], 'the same once it is taken');
  assert.deepEqual(ids(look([{ ...phone, undone: true }], { today: '2026-12-28' })), ['fix-music1-2027-01', 'pay-robin1-2027-01-25'], 'undone: the script does not take it again');
  const paid = { id: 'pay-robin1-2027-01-25', kind: 'paid', amount: 500, at: '2026-12-24T09:00:00.000Z' };
  assert.deepEqual([look([paid]).spendable, look([paid]).free], [9500, 9252]);
  assert.equal(ids(look([{ ...paid, undone: true }])).length, 3, 'open again');
  const buy = { id: 'buy-1', kind: 'buy', amount: 52, at: '2026-12-24T09:00:00.000Z' };
  assert.deepEqual([look([buy]).free, look([buy]).isLow], [9200, false]);
});

test('one on payday itself is for the next salary, and one that I just added counts', () => {
  const on = (day, since = '2026-12-01') => ids(look([], { costs: [{ id: 'gym001', name: 'Gym', amount: 200, day, since }] }));
  assert.deepEqual([on(25), on(24), on(23), on(31)], [['fix-gym001-2026-12'], ['fix-gym001-2026-12', 'fix-gym001-2027-01'], ['fix-gym001-2026-12', 'fix-gym001-2027-01'], ['fix-gym001-2026-12']]);
  assert.deepEqual(on(23, '2026-12-24'), ['fix-gym001-2027-01'], 'not from before I added it');
  assert.deepEqual(on(24, undefined), ['fix-gym001-2026-12', 'fix-gym001-2027-01']);
});

test('one that my balance has already, because I looked after it was taken', () => {
  const start = { id: 'money-set', kind: 'set', amount: 4000, at: '2026-12-28T12:00:00.000Z' };
  assert.deepEqual(ids(look([], { start, today: '2026-12-28' })), ['fix-music1-2027-01', 'pay-robin1-2027-01-25']);
});

test('a payment of mine that is late still has to be paid', () => {
  assert.deepEqual(ids(look([], { costs: [{ ...COSTS[2], since: '2026-12-22' }] })), ['pay-robin1-2026-12-23', 'pay-robin1-2027-01-25']);
});

test('the heist’s cut, once', () => {
  const cutId = 'cut-rome0001-2026-12-23';
  const cut = { id: cutId, kind: 'cut', amount: 1000, heist: HEIST.id, at: '2026-12-22T23:00:00.000Z' };
  const now = (heist, more = [], options) => look(more, { costs: [], heist: { ...HEIST, ...heist }, today: '2026-12-23', ...options });
  assert.deepEqual([now({}).free, now({}, [cut]).free, now({}, [cut]).spendable], [9000, 9000, 9000], 'before and after the script took it');
  assert.deepEqual(ids(now({}, [{ ...cut, undone: true }])), []);
  assert.deepEqual([now({ autoCut: false }).free, now({ autoCut: false }, [cut]).free], [9000, 9000]);
  assert.deepEqual(ids(now({ autoCut: false }, [{ ...cut, undone: true }])), [cutId], 'mine to fund again');
  assert.deepEqual(ids(now({ autoSince: '2026-12-23' })), [], 'the automatic cuts start after this one');
  for (const none of [{ cut: 0 }, { started: '2026-12-23' }, { deadline: '2026-12-23' }, { over: { kind: 'over' } }]) assert.deepEqual(ids(now(none)), [], JSON.stringify(none));
  // The salary came two days early: the cut goes on payday itself, before the payday after it
  const early = { ...SALARY, at: '2026-12-21T12:00:00.000Z', from: undefined };
  for (const autoCut of [true, false]) assert.deepEqual(ids(now({ autoCut }, [], { start: early, today: '2026-12-21', paydays: ['2026-11-25', ...PAYDAYS] })), [cutId]);
  assert.deepEqual(ids(now({}, [], { start: { ...SALARY, from: '2026-11-25', at: '2026-11-25T08:00:00.000Z' }, today: '2026-12-21', paydays: ['2026-11-25', ...PAYDAYS] })), [], 'the next payday’s cut is for the next salary');
});

test('short before payday, and nothing to say without a balance or this month’s salary', () => {
  const small = look([], { start: { ...SALARY, amount: 700.5 } });
  assert.deepEqual([small.free, small.short, small.perDay, small.spendable, small.isLow], [-47.5, 47.5, null, 700.5, true]);
  assert.deepEqual([look([], { start: { ...SALARY, amount: 748 } }).perDay, look([], { start: { ...SALARY, amount: 748 } }).short], [0, 0]);
  const none = look([], { start: null });
  assert.deepEqual([none.free, none.coming, none.perDay, none.short], [null, [], null, 0]);
  const nothing = look([], { costs: [] });
  assert.deepEqual([nothing.coming, nothing.free, nothing.perDay], [[], 10000, 312], 'the line is hidden, and a day left is of everything');
  const due = look([], { start: { id: 'a', kind: 'set', amount: 900, at: '2026-12-10T08:00:00.000Z' }, today: '2026-12-23' });
  assert.deepEqual([due.salaryDue, due.free, due.short], [true, null, 0]);
});
