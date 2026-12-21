// Tests for js/heist.js and what js/wallet.js does with heists. Every heist, name and amount here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
const { heistNow, lastChange, momentOf, paydayCut, paydaysBetween, suggestCut, takeOf, weekHeist } = await import('../js/heist.js');
const { amountOf, changesBetween, isMinus, outgoing, overview } = await import('../js/money.js');
const { recapOf } = await import('../js/recap.js');
const { getHeistChanges, noteHeist } = await import('../js/sync.js');
const { openGame } = await import('../js/store.js');
const wallet = await import('../js/wallet.js');

const TODAY = '2026-12-14';
const HEIST = {
  id: 'rome0001', name: 'The Rome Job', target: 10000, deadline: '2027-04-10', cut: 2500, autoCut: true, autoSince: TODAY, started: TODAY, created: '2026-12-14T07:00:00.000Z',
  steps: [{ id: 'hotel001', title: 'Book the hotel', due: '2027-02-01', estimate: 3000 }, { id: 'route001', title: 'Plan the route', due: '2027-01-10' }],
};
let n = 0;
const entry = (kind, amount, at, more) => ({ id: `${kind}-${n++}`, kind, amount, at: `${at}Z`, heist: HEIST.id, ...more });
const cut = (payday, amount = 2500) => entry('cut', amount, `${payday}T00:00:00.000`, { id: `cut-${HEIST.id}-${payday}` });
const spendable = (...entries) => overview({ entries: [{ id: 'money-set', kind: 'set', amount: 5000, at: '2026-12-14T00:00Z' }, ...entries], costs: [], paydays: ['2026-11-25', '2026-12-23'] }, TODAY).spendable;

test('suggests a cut from the paydays left before the deadline', () => {
  assert.deepEqual(paydaysBetween(TODAY, '2027-04-10'), ['2026-12-23', '2027-01-25', '2027-02-25', '2027-03-24']);
  assert.deepEqual(suggestCut(HEIST, 0, TODAY), { left: 4, cut: 2500 });
  assert.deepEqual(suggestCut(HEIST, 1000.5, TODAY), { left: 4, cut: 2250 }, 'rounded up, so it is enough');
  assert.deepEqual(suggestCut(HEIST, 2500, '2026-12-23'), { left: 3, cut: 2500 }, 'today’s payday is not left');
  assert.deepEqual(suggestCut(HEIST, 12000, TODAY), { left: 4, cut: 0 });
  assert.deepEqual(suggestCut({ target: 5000, deadline: '2026-12-23' }, 0, TODAY), { left: 0, cut: null }, 'the deadline itself is too late');
});

test('what goes in the take, and what comes off my cash', () => {
  assert.equal(spendable(), 5000);
  assert.equal(spendable(entry('extra', 300, '2026-12-14T09:00'), entry('cut', 700, '2026-12-14T09:00')), 4000);
  assert.equal(spendable(entry('correction', -300, '2026-12-14T09:00'), entry('correction', 900, '2026-12-14T09:00')), 5000);
  // A step paid by a purchase: off once. From the pocket: the purchase comes back
  const buy = entry('buy', 800, '2026-12-14T09:00', { heist: undefined });
  assert.equal(spendable(buy, entry('prep', 800, '2026-12-14T09:00')), 4200);
  assert.equal(spendable(buy, entry('prep', 800, '2026-12-14T09:00', { pocket: true, back: true })), 5000);
  const all = [entry('extra', 300, TODAY), cut('2026-12-23'), entry('correction', -50.5, TODAY), entry('prep', 800, TODAY), entry('prep', 400, TODAY, { pocket: true }),
    entry('extra', 9, TODAY, { undone: true }), entry('extra', 9, TODAY, { heist: 'other' }), buy];
  assert.equal(takeOf(all, HEIST.id), 3549.5);
  // I still have it, so it isn't spent
  assert.deepEqual([outgoing(cut('2026-12-23')), outgoing(entry('extra', 5, TODAY)), outgoing(entry('prep', 5, TODAY)), outgoing(buy)], [0, 0, 0, 800]);
  assert.deepEqual([isMinus(cut('2026-12-23')), isMinus(entry('correction', 5, TODAY)), isMinus(entry('prep', 5, TODAY))], [true, false, false]);
});

test('on track, or behind with how much is short', () => {
  const now = (today, ...entries) => heistNow({ heist: HEIST, entries, today });
  const first = now(TODAY);
  assert.deepEqual([first.take, first.onTrack, first.next, first.daysLeft, first.percent], [0, true, '2026-12-23', 117, 0]);
  assert.equal(now('2026-12-23').onTrack, true, 'on payday it can still come');
  assert.deepEqual([now('2026-12-24').onTrack, now('2026-12-24').short], [false, 2500]);
  assert.deepEqual([now('2027-01-26', cut('2026-12-23'), entry('extra', 400, TODAY)).short, now('2027-01-26', entry('extra', 5000, TODAY)).onTrack], [2100, true]);
  assert.equal(now('2027-01-25', cut('2027-01-25')).next, '2027-02-25');
  assert.equal(now('2027-04-01').next, null);
  assert.equal(now('2027-04-01', entry('extra', 10000, TODAY)).isHit, true);
});

test('it starts on its first payday, until something is in the take', () => {
  const at = (today, entries = [], more = {}) => heistNow({ heist: { ...HEIST, ...more }, entries, today }).startsOn;
  assert.deepEqual([at(TODAY), at('2026-12-22'), at('2026-12-23'), at('2026-12-24')], ['2026-12-23', '2026-12-23', null, null]);
  assert.equal(at(TODAY, [entry('extra', 5, TODAY)]), null, 'on track then');
  assert.equal(at(TODAY, [entry('extra', 500, TODAY), entry('correction', -500, TODAY)]), '2026-12-23', 'corrected to nothing');
  assert.equal(at('2027-01-10', [], { started: '2027-01-02' }), '2027-01-25', 'the first payday of this heist');
  assert.equal(at(TODAY, [], { deadline: '2026-12-20' }), null, 'no payday before the deadline');
});

test('a step has what it cost once it is paid', () => {
  const mission = `heist-${HEIST.id}-hotel001`;
  const paid = (...entries) => heistNow({ heist: HEIST, entries, today: TODAY, isDone: (id) => id === mission }).steps.map((step) => step.paid);
  const prep = entry('prep', 2875, TODAY, { id: `prep-${mission}`, mission });
  assert.deepEqual([paid(), paid(prep), paid({ ...prep, undone: true }), paid({ ...prep, pocket: true })], [[null, null], [2875, null], [null, null], [2875, null]]);
});

test('the bar has a tick for every payday, and the steps know what is next', () => {
  const now = heistNow({ heist: HEIST, entries: [], today: '2027-01-26', isDone: (id) => id === 'heist-rome0001-route001' });
  assert.deepEqual(now.ticks, [{ at: 0.25, label: 'Dec', passed: true }, { at: 0.5, label: 'Jan', passed: true }, { at: 0.75, label: 'Feb', passed: false }, { at: 1, label: 'Mar', passed: false }]);
  assert.deepEqual([now.done, now.nextStep.title], [1, 'Book the hotel']);
  assert.equal(heistNow({ heist: HEIST, entries: [], today: TODAY }).nextStep.title, 'Plan the route');
  const long = heistNow({ heist: { ...HEIST, cut: 0, deadline: '2028-12-01' }, entries: [], today: TODAY });
  assert.equal(long.ticks.length, 24);
  assert.ok(long.ticks.filter((tick) => tick.label).length <= 8);
});

test('the PAYDAY banner: the cut, or a button to fund it', () => {
  const salary = { kind: 'salary', amount: 20000, at: '2026-12-23T09:00:00.000Z', from: '2026-12-23' };
  const on = (heist, entries = [], extra = {}) => paydayCut({ heist, entries, salary, spendable: 20000, today: '2026-12-23', ...extra });
  assert.deepEqual(on(HEIST, [cut('2026-12-23')], { spendable: 17500 }), { id: HEIST.id, name: HEIST.name, amount: 2500, after: 17500, on: null, canFund: false, payday: '2026-12-23' });
  assert.deepEqual([on(HEIST).after, on(HEIST).canFund], [17500, false], 'the script has not counted it yet');
  assert.equal(on({ ...HEIST, autoCut: false }).canFund, true);
  assert.equal(on({ ...HEIST, autoCut: false }, [cut('2026-12-23')]).canFund, false);
  assert.equal(on(null), null);
  assert.equal(on({ ...HEIST, deadline: '2026-12-23' }), null);
  assert.equal(on({ ...HEIST, started: '2026-12-23' }), null, 'it starts with the next payday');
  // Two days early: the cut goes on the day itself
  const early = paydayCut({ heist: HEIST, entries: [], salary: { ...salary, at: '2026-12-21T09:00:00.000Z', from: undefined }, spendable: 20000, today: '2026-12-21' });
  assert.deepEqual([early.payday, early.on, early.after], ['2026-12-23', '2026-12-23', 17500]);
});

test('without a transfer, the last payday can be funded', () => {
  const heist = { ...HEIST, autoCut: false };
  const fund = (today, ...entries) => heistNow({ heist, entries, today }).toFund;
  assert.deepEqual([fund(TODAY), fund('2026-12-23'), fund('2027-01-05'), fund('2027-01-20')], [null, '2026-12-23', '2026-12-23', null]);
  assert.equal(fund('2027-01-05', cut('2026-12-23', 100)), null);
  assert.equal(heistNow({ heist: HEIST, entries: [], today: '2026-12-24' }).toFund, null);
});

test('TARGET HIT once, and COMPLETE or OVER once', () => {
  const full = [entry('extra', 10000, TODAY)];
  const show = (seen, entries = [], heists = [HEIST]) => momentOf({ heists, entries, seen });
  assert.equal(show(null, full).moment, null, 'a new browser doesn’t show what was there before');
  const start = show(null).seen;
  const hit = show(start, full);
  assert.deepEqual([hit.moment.kind, hit.moment.heist.id], ['hit', HEIST.id]);
  assert.equal(show(hit.seen, full).moment, null);
  // Under the target again and back: still once
  assert.equal(show(show(hit.seen, []).seen, full).moment, null);
  const over = (kind) => [{ ...HEIST, over: { kind, day: '2027-04-10', take: 10000 } }];
  assert.equal(show(hit.seen, full, over('complete')).moment.kind, 'complete');
  const end = show(start, full, over('over'));
  assert.equal(end.moment.kind, 'over', 'without TARGET HIT first');
  assert.equal(show(end.seen, full, over('over')).moment, null);
});

test('the line in the weekly recap', () => {
  const entries = [entry('extra', 1000, '2026-12-14T09:00:00.000'), entry('extra', 1800, '2026-12-22T09:00:00.000'), entry('correction', -300, '2026-12-23T09:00:00.000'), entry('extra', 50, '2026-12-29T09:00:00.000')];
  const heists = [HEIST];
  const recap = (monday, list = heists) => recapOf({ monday, days: {}, entries, heists: list }).heist;
  assert.deepEqual(recap('2026-12-21'), { name: 'The Rome Job', gained: 1500, percent: 25 });
  assert.deepEqual(recap('2026-12-14'), { name: 'The Rome Job', gained: 1000, percent: 10 });
  assert.equal(recap('2026-12-07'), null, 'before it began');
  assert.equal(recap('2026-12-21', []), null);
  const over = [{ ...HEIST, over: { kind: 'complete', day: '2026-12-24' } }];
  assert.ok(recap('2026-12-21', over));
  assert.equal(recap('2026-12-28', over), null);
  assert.equal(weekHeist({ heists: [{ ...HEIST, started: undefined }], entries, from: '2026-12-20T23:00:00.000Z', to: '2026-12-27T23:00:00.000Z' }), null, 'a queued one');
  assert.equal(recapOf({ monday: '2026-12-21', days: {}, entries, heists }).objectives.length, 6, 'not an objective');
});

test('a floating amount for a cut and an extra', () => {
  const before = [entry('buy', 5, TODAY)];
  const list = changesBetween(before.map((e) => ({ ...e })), [...before, entry('extra', 300, TODAY)]);
  assert.match(JSON.stringify(list), /300/);
});

/* ---------- In the app ---------- */

beforeEach(() => {
  saved.clear();
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'test-key-0123456789abcdef' }));
  saved.set('missions.cache.v1', JSON.stringify({ at: 1, missions: [], upcoming: [], trips: [], heists: [HEIST], money: { entries: [], paydays: [] } }));
  openGame('live');
});

test('changes show at once, and what the script keeps stays', () => {
  assert.equal(wallet.getHeists().length, 1, 'the cache is read');
  noteHeist(HEIST.id, { ...HEIST, name: 'The Roman Job', started: undefined });
  noteHeist('lisbon01', { name: 'The Lisbon Job', target: 5000, deadline: '2030-01-01', cut: 0, autoCut: false, steps: [], created: '2026-12-15T07:00:00.000Z' });
  assert.deepEqual(wallet.getHeists().map((h) => [h.id, h.name, h.started]), [['rome0001', 'The Roman Job', TODAY], ['lisbon01', 'The Lisbon Job', undefined]]);
  assert.equal(wallet.getHeist().id, 'rome0001', 'one active, one queued');
  noteHeist(HEIST.id, { gone: true });
  assert.equal(wallet.getHeist().id, 'lisbon01');
  assert.deepEqual(Object.keys(getHeistChanges()), ['rome0001', 'lisbon01']);
});

test('the first salary ever, on payday, has the cut of that morning taken off', () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-23T09:00:00Z') });
  try {
    saved.set('missions.cache.v1', JSON.stringify({ at: 1, missions: [], heists: [HEIST], money: { entries: [cut('2026-12-23')], paydays: ['2026-12-23', '2027-01-25'] } }));
    wallet.addSalary(20000);
    assert.equal(wallet.getWallet().spendable, 17500);
    assert.equal(wallet.cutOnPayday(wallet.getLog().find((e) => e.kind === 'salary')).after, 17500);
  } finally { mock.timers.reset(); }
});

test('add, correct and fund', () => {
  wallet.addToTake(500, 'Sold a lamp');
  assert.equal(wallet.getTake(HEIST.id), 500);
  wallet.correctTake(wallet.takeDifference(420.5));
  assert.equal(wallet.getTake(HEIST.id), 420.5);
  assert.equal(wallet.getLog().find((e) => e.kind === 'correction').amount, -79.5);
  wallet.correctTake(wallet.takeDifference(420.5));
  assert.equal(wallet.getLog().length, 2, 'nothing to correct');
  wallet.fundHeist('2026-12-23', 1000);
  wallet.fundHeist('2026-12-23', 1000);
  assert.equal(wallet.getTake(HEIST.id), 1420.5, 'one cut per payday');
});

test('correcting the take puts the money back in spendable, or takes it off, when I say so', () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T10:00:00Z') });
  try {
    const now = () => [wallet.getTake(HEIST.id), wallet.getWallet().spendable];
    const step = (what) => { mock.timers.tick(1000); what(); return now(); };
    const correct = (amount, options) => step(() => wallet.correctTake(wallet.takeDifference(amount), options));
    assert.deepEqual(step(() => wallet.setBalance(5000)), [0, 5000]);
    assert.deepEqual(step(() => wallet.addToTake(500, 'A lamp')), [500, 4500]);
    assert.deepEqual(correct(0, { cash: true }), [0, 5000], 'the 500 is back');
    const down = wallet.getHeistNow().latest;
    assert.deepEqual([down.kind, down.amount, amountOf(down), isMinus(down), outgoing(down)], ['correction', -500, '500 kr', false, 0]);
    assert.deepEqual(correct(800.5, { cash: true }), [800.5, 4199.5], 'up, from spendable');
    const up = wallet.getHeistNow().latest;
    assert.deepEqual([amountOf(up), isMinus(up), outgoing(up)], ['−800.50 kr', true, 0]);
    assert.deepEqual(correct(300), [300, 4199.5], 'only the number');
    assert.deepEqual(correct(1000), [1000, 4199.5]);
    assert.equal(wallet.getWallet().latest.id, wallet.getHeistNow().latest.id, 'the same last change on both screens');
    // One by one back, the take and spendable together. My balance isn't the heist's, so it stays
    for (const back of [[300, 4199.5], [800.5, 4199.5], [0, 5000], [500, 4500], [0, 5000]]) assert.deepEqual(step(() => wallet.undoEntry(wallet.getHeistNow().latest.id)), back);
    assert.equal(wallet.getHeistNow().latest, null);
  } finally { mock.timers.reset(); }
});

test('the corrections that are in my log already only change the take, as before', () => {
  const old = entry('correction', -500, '2026-12-14T09:00');
  assert.equal(spendable(entry('extra', 500, '2026-12-14T08:00'), old), 4500);
  assert.deepEqual([amountOf(old), isMinus(old)], ['−500 kr', false]);
  assert.deepEqual(changesBetween([], [old]).deltas, []);
  assert.deepEqual(changesBetween([], [{ ...old, cash: true }]).deltas, [500]);
  const other = entry('extra', 5, '2026-12-14T10:00', { heist: 'other' });
  assert.equal(lastChange([old, other, entry('buy', 9, '2026-12-14T11:00', { heist: undefined })], HEIST.id), old, 'only what is about this heist');
});

test('a step finished by hand counts what I guessed, and undoing takes it out', () => {
  const step = wallet.stepOf('heist-rome0001-hotel001');
  wallet.notePrep(step);
  assert.equal(wallet.getTake(HEIST.id), 3000);
  wallet.undoEntry('prep-heist-rome0001-hotel001');
  assert.equal(wallet.getTake(HEIST.id), 0);
  wallet.notePrep(step);
  assert.equal(wallet.getTake(HEIST.id), 3000, 'and again');
  wallet.notePrep(wallet.stepOf('heist-rome0001-route001'));
  assert.equal(wallet.getLog().length, 1, 'nothing to count without an estimate');
  wallet.notePrep({ ...step, pocket: true });
  assert.equal(wallet.getTake(HEIST.id), 0);
  assert.equal(wallet.stepOf('mail-x'), null);
});
