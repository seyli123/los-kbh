// Tests for js/money.js and js/wallet.js: my real cash. All amounts are made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { amountFrom, balanceText, changesBetween, kr, outgoingIn, overview, plainPaydays, withChanges } = await import('../js/money.js');
const { addSalary, getLog, getWallet, notePaid, paymentOf, setBalance, setVault, undoEntry } = await import('../js/wallet.js');

const TODAY = '2026-12-14';
const PAYDAYS = ['2026-11-25', '2026-12-25', '2027-01-25', '2027-02-25'];
let n = 0;
const entry = (kind, amount, at, more) => ({ id: `${kind}-${n++}`, kind, amount, at: `${at}Z`, ...more });
const look = (entries, { today = TODAY, costs = [], paydays = PAYDAYS } = {}) => overview({ entries: entries.sort((a, b) => a.at.localeCompare(b.at)), costs, paydays }, today);

test('writes and reads amounts', () => {
  assert.deepEqual([kr(4820), kr(86.5), kr(86.5, { exact: true }), kr(86, { exact: true }), kr(-120)], ['4,820 kr', '87 kr', '86.50 kr', '86 kr', '−120 kr']);
  for (const [text, amount] of [['12500', 12500], ['12.500', 12500], ['12,500 kr', 12500], ['12 500,50', 12500.5], ['86.5', 86.5], ['0', 0]]) assert.equal(amountFrom(text), amount, text);
  for (const text of ['', '-5', 'abc', '5 apples', '1.2.', '999999999']) assert.equal(amountFrom(text), null, text);
});

test('what I can spend starts at the last salary or look at my account', () => {
  assert.equal(look([]).spendable, null);
  assert.equal(look([entry('buy', 50, '2026-12-01T10:00')]).spendable, null);
  const start = entry('set', 1000, '2026-12-02T10:00');
  const list = [entry('buy', 50, '2026-12-01T10:00'), start, entry('buy', 86.5, '2026-12-03T10:00'), entry('fix', 99, '2026-12-04T10:00'), entry('paid', 300, '2026-12-05T10:00'), entry('vault', 7, '2026-12-05T10:00')];
  assert.equal(look(list).spendable, 514.5);
  assert.equal(look(list).vault, 7);
  assert.equal(look([...list, entry('buy', 1, '2026-12-06T10:00', { undone: true })]).spendable, 514.5);
  assert.equal(look([...list, entry('set', 400, '2026-12-07T10:00')]).spendable, 400);
});

test('what moves on the screen when a payment turns out to be a purchase, and when I undo that', () => {
  const fix = entry('fix', 300, '2026-12-16T00:00', { id: 'fix-bike01-2026-12' });
  const buy = entry('buy', 300.5, '2026-12-17T10:00');
  const before = withChanges([fix, buy], {});
  const after = withChanges([fix, { ...buy, bill: fix.id }], {});
  assert.deepEqual([changesBetween(before, after).deltas, changesBetween(after, before).deltas], [[300], [-300]]);
  assert.deepEqual(changesBetween(withChanges([fix], {}), after).deltas, [-300.5, 300], 'both at once');
});

test('a purchase that Revolut changed takes off the new amount, and after a balance only the difference', () => {
  const trip = { updates: [{ at: '2026-12-04T10:00Z', more: 24 }, { at: '2026-12-06T10:00Z', more: -9 }] };
  const list = (balanceAt, more) => [entry('set', 1000, balanceAt), entry('buy', 30, '2026-12-03T10:00', { ...trip, ...more })];
  assert.equal(look(list('2026-12-02T10:00')).spendable, 970);
  assert.equal(look(list('2026-12-03T12:00')).spendable, 985, 'the first 15 kr were in the balance');
  assert.equal(look(list('2026-12-05T10:00')).spendable, 1009, 'the last change gave 9 kr back');
  assert.equal(look(list('2026-12-07T10:00')).spendable, 1000);
  assert.equal(look(list('2026-12-03T12:00', { undone: true })).spendable, 1000);
  assert.equal(look(list('2026-12-05T10:00', { amount: 0 })).spendable, 1009, 'also when nothing is left of it');
  const [, buy] = list('2026-12-02T10:00');
  assert.equal(outgoingIn(buy, (at) => at < '2026-12-04'), 30, 'the week of the purchase has all of it');
  // What rises from the number is only the difference
  assert.deepEqual(changesBetween([{ ...buy, amount: 15, updates: [] }], [buy]).deltas, [-15]);
});

test('writes a balance in its own currency', () => {
  assert.deepEqual([{ currency: 'DKK', balance: 345.67, kr: 345.67 }, { currency: 'EUR', balance: 96.3, kr: 719 }, { currency: 'PLN', balance: 1010 }].map(balanceText),
    ['346 kr', '96 € (≈ 719 kr)', '1,010 PLN']);
});

test('the salary counts from payday, also when I enter it later', () => {
  const list = [entry('set', 900, '2026-12-14T10:00'), entry('buy', 100, '2026-12-24T10:00'), entry('fix', 50, '2026-12-24T23:00'), entry('buy', 20, '2026-12-26T10:00')];
  const at = (today, more = []) => look([...list, ...more], { today });
  assert.equal(at('2026-12-24').salaryDue, false);
  assert.deepEqual([at('2026-12-25').salaryDue, at('2026-12-25').isPayday], [true, true]);
  assert.equal(at('2026-12-27').salaryDue, true);
  const after = at('2026-12-27', [entry('salary', 20000, '2026-12-27T09:00', { from: '2026-12-25' })]);
  assert.deepEqual([after.spendable, after.salaryDue, after.next, after.daysLeft], [19930, false, '2027-01-25', 29]);
});

test('not due in the month I began, and a look at my account does not count as the salary', () => {
  assert.equal(look([]).salaryDue, false);
  assert.equal(look([entry('set', 900, '2026-12-01T10:00')]).salaryDue, false);
  assert.equal(look([entry('set', 900, '2026-12-01T10:00'), entry('set', 800, '2026-12-25T06:00')], { today: '2026-12-25' }).salaryDue, true);
});

test('a salary that comes early is for the month after payday', () => {
  const early = look([entry('buy', 40, '2026-12-23T08:00'), entry('salary', 20000, '2026-12-23T09:00')], { today: '2026-12-23' });
  assert.deepEqual([early.next, early.daysLeft, early.canBeEarly, early.spendable], ['2027-01-25', 33, false, 20000]);
  assert.equal(look([], { today: '2026-12-20' }).canBeEarly, true);
  assert.equal(look([], { today: '2026-12-19' }).canBeEarly, false);
});

test('counts down to payday, and turns low at 7,500', () => {
  const w = look([entry('set', 4820, '2026-12-14T08:00')]);
  assert.deepEqual([w.daysLeft, w.isLow], [11, true]);
  assert.ok(Math.abs(w.part - 11 / 30) < 0.001);
  assert.equal(look([entry('set', 7500, '2026-12-14T08:00')]).isLow, true);
  assert.equal(look([entry('set', 7500.5, '2026-12-14T08:00')]).isLow, false);
});

test('knows the paydays when the script does not tell, or not any more', () => {
  assert.deepEqual(plainPaydays('2026-07-25'), ['2026-07-24', '2026-08-25', '2026-09-25', '2026-10-23']);
  assert.deepEqual(plainPaydays('2026-07-24')[0], '2026-07-24');
  assert.equal(look([], { today: '2027-06-01' }).next, '2027-06-25');
});

test('this month has what I pay myself first, and what I forgot', () => {
  const costs = [{ id: 'music', name: 'Music', amount: 99, day: 31, since: '2026-11-01' }, { id: 'robin', name: 'Robin', amount: 500, day: null, since: '2026-11-20' }];
  const list = look([], { costs }).payments;
  assert.deepEqual(list.map((p) => [p.id, p.due, p.isDone, p.isLate]), [
    ['pay-robin-2026-11-25', '2026-11-24', false, true], ['pay-robin-2026-12-25', '2026-12-24', false, false], ['fix-music-2026-12', '2026-12-31', false, false],
  ]);
  const paid = look([{ ...entry('paid', 500, '2026-12-14T10:00'), id: 'pay-robin-2026-11-25' }, { ...entry('fix', 89, '2026-12-14T10:00'), id: 'fix-music-2026-12' }], { costs }).payments;
  assert.deepEqual(paid.map((p) => [p.id, p.isDone, p.amount]), [['pay-robin-2026-12-25', false, 500], ['fix-music-2026-12', true, 89]]);
});

test('what rises from the number', () => {
  const before = [entry('set', 1000, '2026-12-01T10:00'), entry('buy', 86, '2026-12-02T10:00')];
  const now = [...before, entry('buy', 45, '2026-12-03T10:00'), entry('salary', 9000, '2026-12-04T10:00'), entry('vault', 5, '2026-12-04T10:00'), entry('set', 5, '2026-12-04T11:00')];
  assert.deepEqual(changesBetween(before, now).deltas, [-45, 9000]);
  assert.equal(changesBetween(before, now).salary.amount, 9000);
  assert.deepEqual(changesBetween(before, [before[0], { ...before[1], undone: true }]).deltas, [86]);
  assert.deepEqual(changesBetween(before, [before[0]]).deltas, [], 'the script forgot an old one');
  assert.deepEqual(changesBetween(now, now), { deltas: [], salary: null });
});

/* ---------- In this browser ---------- */

const live = (cached, costs = '') => {
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'x', key: 'y' }));
  saved.set('missions.cache.v1', JSON.stringify({ at: 0, missions: [], money: cached }));
  saved.set('missions.costs.v1', JSON.stringify({ address: costs }));
};
beforeEach(() => { saved.clear(); mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(`${TODAY}T10:00:00Z`) }); });

test('my own changes count before the script has them, and can be undone one by one', () => {
  live({ entries: [entry('set', 1000, '2026-12-10T10:00'), entry('buy', 86, '2026-12-11T10:00')], paydays: PAYDAYS }, JSON.stringify([{ id: 'robin', name: 'Robin', amount: 500, day: null, since: '2026-12-01' }]));
  assert.equal(getWallet().spendable, 914);
  notePaid(paymentOf('pay-robin-2026-12-25'));
  assert.equal(getWallet().spendable, 414);
  mock.timers.tick(1000);
  setVault(5000);
  mock.timers.tick(1000);
  setBalance(2000);
  assert.deepEqual([getWallet().spendable, getWallet().vault], [2000, 5000]);
  for (const [spendable, vault] of [[414, 5000], [414, null], [914, null], [1000, null], [null, null]]) {
    undoEntry(getWallet().latest.id);
    assert.deepEqual([getWallet().spendable, getWallet().vault], [spendable, vault]);
  }
  assert.equal(getLog().length, 5, 'the log keeps them');
  assert.equal(paymentOf('pay-nobody-2026-12-25'), null);
  assert.equal(paymentOf('mail-x'), null);
});

test('without a script that knows about cash, everything still works here', () => {
  live(undefined);
  assert.deepEqual([getWallet().spendable, getWallet().vault, getWallet().latest, getWallet().next], [null, null, null, '2026-12-23']);
  addSalary(100);
  assert.equal(getWallet().spendable, 100);
});

test('the demo has a month of its own, also on payday, and starts again the next day', () => {
  for (const day of [TODAY, '2026-12-25', '2026-07-24', '2026-10-01', '2026-03-29']) {
    mock.timers.setTime(Date.parse(`${day}T10:00:00Z`));
    const { spendable, vault, salaryDue, payments } = getWallet();
    assert.ok(spendable > 7500 && spendable <= 9949 && vault > 0 && !salaryDue, `${day}: ${spendable}`);
    assert.deepEqual(payments.map((p) => p.isLate), [false, false, false], day);
    assert.ok(getWallet().coming.every((p) => p.due >= day), `${day}: nothing is coming that should be taken already`);
  }
  addSalary(20000);
  assert.equal(getWallet().spendable, 20000);
  mock.timers.tick(86400000);
  assert.notEqual(getWallet().spendable, 20000);
});

test('changes go on top of the log by id', () => {
  const list = [{ id: 'a', at: '2' }, { id: 'b', at: '1' }];
  assert.deepEqual(withChanges(list, { a: { at: '3', undone: true }, c: { at: '0' } }).map((e) => [e.id, e.undone]), [['c', undefined], ['b', undefined], ['a', true]]);
});

test('a payment that cleared by itself only takes something off with a receipt', () => {
  const start = entry('set', 1000, '2026-12-02T10:00');
  const byPurchase = [entry('buy', 99, '2026-12-03T10:00'), entry('clear', 99, '2026-12-03T10:00', { via: 'purchase', mission: 'mail-a', name: 'Musik' })];
  assert.equal(look([start, ...byPurchase]).spendable, 901, 'the purchase took it');
  const receipt = entry('clear', 450, '2026-12-04T10:00', { via: 'receipt', mission: 'mail-b', name: 'Strøm', charge: true });
  assert.equal(look([start, ...byPurchase, receipt]).spendable, 451);
  assert.equal(look([start, ...byPurchase, { ...receipt, charge: undefined }]).spendable, 901, 'one that a purchase paid already');
  assert.equal(look([start, ...byPurchase, { ...receipt, undone: true }]).spendable, 901);
  assert.deepEqual(look([start, ...byPurchase, receipt]).cleared.map((e) => e.mission), ['mail-b', 'mail-a']);
  assert.deepEqual(changesBetween([start], [start, receipt]).deltas, [-450]);
});

test('a purchase abroad shows its kroner, and what it cost there', async () => {
  const { amountOf, originalOf } = await import('../js/money.js');
  const buy = (more) => ({ kind: 'buy', amount: 93, at: '2026-12-21T08:00:00.000Z', ...more });
  assert.equal(amountOf(buy({ original: 12.5, currency: 'EUR' })), '−93 kr');
  assert.deepEqual([['EUR', 12.5], ['USD', 8.4], ['GBP', 3], ['THB', 500], ['SEK', 1250.5]].map(([currency, original]) => originalOf(buy({ currency, original }))),
    ['€12.50', '$8.40', '£3', '500 THB', '1,250.50 SEK']);
  assert.equal(originalOf(buy()), '', 'nothing in kroner');
  assert.equal(amountOf(buy({ amount: 0, original: 500, currency: 'THB', needsRate: true })), '−? kr', 'waiting for a rate');
});
