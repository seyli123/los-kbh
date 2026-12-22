// Tests of features together: the real app modules on one side, the real Code.gs on the other, one story at a time.
// Every name, store and amount here is made up. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import vm from 'node:vm';
import { KEY, server } from './server.mjs';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const { BOSS, CHARACTER, RECAP } = await import('../js/config.js');
const { addDays, collect, dayOf, mealSlot, stats } = await import('../js/character.js');
const { bossDay, bossNow, pardonOf } = await import('../js/boss.js');
const { loadBoss, loadLog, loadMissions, wantedLevel } = await import('../js/missions.js');
const { heat } = await import('../js/wanted.js');
const { lastWeek, mondayOf, recapOf, starsOf } = await import('../js/recap.js');
const { addSalary, addToTake, correctTake, cutOnPayday, fundHeist, getBillAsks, getHeistNow, getHeists, getLog, getRevolut, getWallet, noteBill, notePrep, needsCorrectionScript, notePaid, revolutTotal, setBalance, stepOf, takeDifference, undoEntry } = await import('../js/wallet.js');
const { prepId } = await import('../js/heist.js');
const { allDone, complete, openGame, undo } = await import('../js/store.js');
const { connect, getCached, getSlept, noteChange, noteHeist, setDecisions, setMine, getDecisions, sync } = await import('../js/sync.js');

const MONDAY = '2026-12-14';
// One phone and one script, with the same clock. `at` moves both.
async function world({ day = MONDAY, time = '08:00', mails = [], job = false } = {}) {
  mock.timers.reset();
  saved.clear();
  const zone = (d) => (d > '2026-10-25' && d < '2027-03-28' ? '+01:00' : '+02:00');
  const moment = (d, t) => Date.parse(`${d}T${t}:00${zone(d)}`);
  const s = server({ mails, job, now: moment(day, time) });
  mock.timers.enable({ apis: ['Date'], now: moment(day, time) });
  const w = {
    s, isOnline: true, sent: [],
    at(d, t) { const ms = moment(d, t); s.later(ms - s.context.Date.now()); mock.timers.setTime(ms); s.context.refresh(); },
    async sync() { return sync(); },
    missions: () => loadMissions(),
    find: (title) => loadMissions().find((m) => m.title.includes(title)),
    // What app.js does when I tap Done, and Undo
    async finish(m) { const step = m.ids.map(stepOf).find(Boolean); if (step) notePrep(step); complete(m); noteChange(m.id); if (w.isOnline) await sync(); },
    async undo(m) { undo(m.id); undoEntry(prepId(m.id)); noteChange(m.id); if (w.isOnline) await sync(); },
  };
  globalThis.fetch = async (address) => {
    if (!w.isOnline) throw new TypeError('offline');
    const parameter = Object.fromEntries(new URL(address).searchParams);
    w.sent.push(parameter);
    return { json: async () => s.get(parameter) };
  };
  openGame('live');
  await connect({ url: 'https://script.google.com/macros/s/made-up/exec', key: KEY });
  openGame('live');
  await sync();
  return w;
}
// Like starLevel, myDays and weekRecap in app.js
const boss = () => bossNow({ boss: loadBoss(), done: allDone(), missions: loadMissions() });
const starLevel = () => Math.max(0, wantedLevel(loadMissions()) - pardonOf(boss()));
const days = () => collect({ log: loadLog(), done: allDone(), slept: getSlept(), today: dayOf(Date.now()), boss: bossDay(loadBoss(), allDone()) });
const character = () => stats({ ...days(), today: dayOf(Date.now()), now: new Date() });
const recap = (monday = lastWeek(Date.now())) => recapOf({
  monday, days: days().days, week: starsOf(monday, getCached().weeks), starsNow: starLevel(), entries: getLog(), heists: getHeists(),
});
const row = (r, id) => r.objectives.find((o) => o.id === id);

const HEIST = {
  id: 'rome0001', name: 'The Rome Job', target: 10000, deadline: '2027-04-10', cut: 2500, autoCut: true, created: `${MONDAY}T06:00:00.000Z`,
  steps: [{ id: 'hotel001', title: 'Book Hotel Bellavista', due: '2026-12-14', estimate: 3000 }],
};
async function planned(options) {
  const w = await world({ day: MONDAY, time: '06:30', ...options });
  setBalance(9000);
  noteHeist(HEIST.id, HEIST);
  await w.sync();
  return w;
}

const scriptTake = (s, entries, id) => { s.context.entries = entries; return vm.runInContext(`takeOf_(entries, '${id}')`, s.context); };

/* ---------- Stars ---------- */

test('the pardon of the boss, the WANTED card, the script and the recap agree, all week', async () => {
  const w = await world({ time: '06:30' }); // before the boss is picked
  w.s.post({ reminders: [
    { title: 'Pay the electricity bill', due: '2026-12-10' }, { title: 'Pay the phone bill', due: '2026-12-05' },
    { title: 'Clean the kitchen', due: '2026-12-05' }, { title: 'Settle the rykker from Musikbox', due: '2026-12-09' },
  ] });
  w.at(MONDAY, '08:00');
  await w.sync();
  const agree = (when) => {
    const result = w.s.get();
    assert.equal(starLevel(), result.stars, when);
    // The card is what's behind the stars, before the pardon
    assert.equal(Math.min(5, heat(loadMissions()).total), wantedLevel(loadMissions()), when);
    return result.stars;
  };
  assert.equal(agree('Monday'), 5);
  await w.finish(boss().mission);
  assert.equal(boss().kind, 'beaten');
  const pardoned = agree('beaten');
  assert.equal(pardoned, wantedLevel(loadMissions()) - BOSS.pardon);
  for (let i = 1; i < 6; i++) {
    w.at(addDays(MONDAY, i), '12:00');
    await w.sync();
    agree(addDays(MONDAY, i));
  }
  // On Sunday I beat the boss again, and what is left is the pardon's
  w.at('2026-12-20', '12:00');
  await w.sync();
  const last = boss();
  assert.equal(last.kind, 'active');
  const other = loadMissions().find((m) => m.id !== last.mission.id && heat([m]).total);
  if (other) await w.finish(other);
  await w.finish(last.mission);
  const sunday = agree('Sunday');
  w.at('2026-12-20', '20:10');
  await w.sync();
  const wanted = recap();
  assert.equal(getCached().weeks[MONDAY].end, sunday);
  const { value } = row(wanted, 'wanted');
  assert.equal(value === 'Clean' ? '0' : value.split(' → ')[1], sunday ? '★'.repeat(sunday) : '0');
  assert.equal(row(wanted, 'wanted').passed, sunday === 0);
});

/* ---------- Money ---------- */

for (const how of ['a purchase', 'both Wallet and Revolut', 'a tap', 'a tap, and then its purchase']) {
  test(`a payment that is a heist’s step and the daily boss counts once, by ${how}`, async () => {
    const w = await planned();
    w.at(MONDAY, '09:00');
    await w.sync();
    assert.equal(boss().mission.title, 'Book Hotel Bellavista', 'its step is the boss');
    const before = character().respect;
    if (how.startsWith('a tap')) await w.finish(boss().mission);
    if (how !== 'a tap') w.s.post({ store: 'Hotel Bellavista', amount: '3.000 kr', time: `${MONDAY}T09:00` });
    if (how.startsWith('both')) w.s.post({ title: 'Hotel Bellavista', body: 'Paid 3.000 kr. at Hotel Bellavista\nDKK Balance: 6.000 kr.', time: `${MONDAY}T09:01` });
    await w.sync();
    await w.sync();
    assert.equal(boss().kind, 'beaten');
    assert.equal(character().respect - before, CHARACTER.perBoss, '+12, and not +3 on top');
    assert.equal(getHeistNow().take, 3000, 'in the take once');
    // A tap says nothing about the money: only a purchase or a receipt takes it off
    assert.equal(getWallet().spendable, how === 'a tap' ? 9000 : 6000, 'off once');
    w.at('2026-12-20', '20:10');
    await w.sync();
    const week = recap();
    assert.equal(week.respect, CHARACTER.perBoss);
    assert.equal(week.spent, how === 'a tap' ? 0 : 3000);
    assert.equal(row(week, 'missions').value, `1 / ${RECAP.missions}`);
    assert.deepEqual(week.bosses.beaten, 1);
  });
}

test('undoing that step takes back the Respect and the take', async () => {
  const w = await planned();
  w.at(MONDAY, '09:00');
  await w.sync();
  const m = boss().mission;
  const before = character().respect;
  await w.finish(m);
  await w.undo(m);
  assert.deepEqual([character().respect, getHeistNow().take, boss().kind], [before, 0, 'active']);
  await w.finish(m);
  assert.deepEqual([character().respect - before, getHeistNow().take], [CHARACTER.perBoss, 3000]);
});

test('payday: the cut in the banner, in the take and off what I can spend', async () => {
  for (const [day, time] of [['2026-12-23', '09:00'], ['2026-12-24', '12:00'], ['2026-12-21', '12:00']]) {
    const w = await planned();
    w.at(day, time); // on payday, a day late, and two days early
    await w.sync();
    addSalary(20000);
    const banner = cutOnPayday(getLog().findLast((e) => e.kind === 'salary'));
    await w.sync();
    if (day < '2026-12-23') {
      assert.deepEqual([banner.amount, banner.after, banner.on], [2500, 17500, '2026-12-23'], 'what goes on the day itself');
      assert.equal(getWallet().spendable, 20000);
      w.at('2026-12-23', '08:00'); await w.sync();
    } else assert.deepEqual([banner.amount, banner.after], [2500, 17500], day);
    assert.equal(getWallet().spendable, 17500, day);
    assert.equal(getHeistNow().take, 2500, day);
    assert.equal(getLog().filter((e) => e.kind === 'cut' && !e.undone).length, 1, day);
  }
});

test('correcting the take moves the cash in every browser, and waits for a script that knows it', async () => {
  for (const isOlder of [false, true]) {
    const w = await planned();
    const { get } = w.s;
    // What Code.gs did before: no `movesCash`, and it didn't keep `cash`
    if (isOlder) w.s.get = (p) => { const answer = get(p); if (answer.money) delete answer.money.movesCash; return answer; };
    await w.sync();
    w.at(MONDAY, '09:00'); addToTake(500, 'A lamp'); await w.sync();
    w.at(MONDAY, '09:05'); correctTake(takeDifference(0), { cash: true }); await w.sync();
    assert.deepEqual([getHeistNow().take, getWallet().spendable], [0, 9000], 'here at once');
    assert.equal(needsCorrectionScript(), isOlder);
    if (isOlder) {
      assert.deepEqual(get().money.entries.filter((e) => e.kind === 'correction'), [], 'not sent, or the cash would be lost');
      w.s.get = get; // the new version is there
      await w.sync();
    }
    const { entries } = get().money;
    assert.deepEqual(entries.filter((e) => e.kind === 'correction').map((e) => [e.amount, e.cash]), [[-500, true]]);
    assert.equal(scriptTake(w.s, entries, HEIST.id), 0);
    saved.delete('missions.money.v1'); // another browser only has the script's log
    assert.deepEqual([getHeistNow().take, getWallet().spendable, needsCorrectionScript()], [0, 9000, false]);
    undoEntry(getHeistNow().latest.id); await w.sync();
    assert.deepEqual([getHeistNow().take, getWallet().spendable], [500, 8500], 'and Undo takes both back');
  }
});

// Two bills that go by themselves and one that I pay myself, all made up
const COSTS = [{ id: 'music1', name: 'Musikbox', amount: 99.5, day: 8 }, { id: 'phone1', name: 'Phone', amount: 149, day: 28 }, { id: 'robin1', name: 'Pay back Robin', amount: 500, day: null }];
const coming = () => getWallet().coming.map((p) => [p.name, p.due, p.amount]);

test('a whole payday adds up, with and without the automatic cut: salary, cut, banner, and each bill', async () => {
  for (const autoCut of [true, false]) {
    const w = await planned();
    noteHeist(HEIST.id, { ...HEIST, autoCut, steps: [] });
    setMine('costs', JSON.stringify(COSTS));
    await w.sync();
    // The sum is always the same: what I have, minus what still comes, is what is free
    const step = async (day, time, spendable, bills, take, what) => {
      w.at(day, time);
      await what?.();
      await w.sync();
      const wallet = getWallet();
      const name = `${autoCut ? 'automatic' : 'by hand'}, ${day} ${time}`;
      assert.equal(wallet.spendable, spendable, `spendable, ${name}`);
      assert.deepEqual(coming(), bills, name);
      assert.equal(wallet.free, spendable - bills.reduce((sum, [, , amount]) => sum + amount, 0), `free, ${name}`);
      assert.equal(wallet.perDay, Math.floor(wallet.free / wallet.daysLeft), `a day, ${name}`);
      assert.equal(getHeistNow().take, take, `the take, ${name}`);
      // Another browser only has the script's log
      const { entries } = w.s.get().money;
      assert.equal(entries.filter((e) => !e.undone && e.kind === 'cut').length, take ? 1 : 0);
      assert.equal(new Set(entries.map((e) => e.id)).size, entries.length);
    };
    const robin = (month) => ['Pay back Robin', month, 500];
    const [phone, music, cut] = [['Phone', '2026-12-28', 149], ['Musikbox', '2027-01-08', 99.5], ['The Rome Job’s cut', '2026-12-23', 2500]];
    // The phone is after payday, so it's for the new salary. Nothing for the 8th: I added it later that month
    await step('2026-12-21', '12:00', 9000, [robin('2026-12-22')], 0);
    await step('2026-12-22', '12:00', 8500, [], 0, () => w.finish(w.find('Robin')).then(() => notePaid({ id: 'pay-robin1-2026-12-23', amount: 500, name: 'Pay back Robin' })));
    assert.equal(getWallet().perDay, 8500);
    // Payday, before I entered the salary: last month's money is no use for the new bills
    w.at('2026-12-23', '07:00'); await w.sync();
    assert.deepEqual([getWallet().salaryDue, getWallet().free, getWallet().coming, getWallet().perDay], [true, null, [], null]);
    assert.equal(getWallet().spendable, autoCut ? 6000 : 8500);
    w.at('2026-12-23', '09:00'); addSalary(20000);
    const banner = cutOnPayday(getLog().findLast((e) => e.kind === 'salary'));
    assert.deepEqual([banner.amount, banner.after, banner.canFund], [2500, 17500, !autoCut]);
    if (autoCut) assert.equal(getWallet().spendable, banner.after, 'the cut of this morning is off already');
    else {
      await step('2026-12-23', '09:01', 20000, [cut, phone, music, robin('2027-01-24')], 0);
      fundHeist(banner.payday, banner.amount);
    }
    await step('2026-12-23', '09:05', banner.after, [phone, music, robin('2027-01-24')], 2500);
    await step('2026-12-28', '08:00', 17351, [music, robin('2027-01-24')], 2500);
    await step('2027-01-08', '08:00', 17251.5, [robin('2027-01-24')], 2500);
    await step('2027-01-23', '08:00', 16751.5, [], 2500, () => notePaid({ id: 'pay-robin1-2027-01-25', amount: 500, name: 'Pay back Robin' }));
  }
});

/* ---------- A purchase that is a monthly payment ---------- */

// Bike is 300 kr on the 16th, Musikbox 99 kr on the 18th
const BILLS = [{ id: 'bike01', name: 'Bike', amount: 300, day: 16 }, { id: 'music1', name: 'Musikbox', amount: 99, day: 18 }];
async function withBills(options, costs = BILLS) {
  const w = await world(options);
  setMine('costs', JSON.stringify(costs));
  setBalance(5000);
  await w.sync();
  w.buy = async (day, time, store, amount) => { w.at(day, time); const answer = w.s.post({ store, amount, time: `${day}T${time}:00+01:00` }); await w.sync(); return answer; };
  w.revolut = async (day, time, store, amount) => { w.at(day, time); const answer = w.s.post({ title: store, body: `Paid ${amount} at ${store}`, time: `${day}T${time}:00+01:00` }); await w.sync(); return answer; };
  w.go = async (day) => { w.at(day, '20:00'); await w.sync(); };
  return w;
}
const cash = () => { const { spendable, free } = getWallet(); return [spendable, free]; };
const asked = () => getBillAsks().map(({ buy, bills }) => [buy.name, ...bills.map((b) => b.name)]);
const billRow = (name) => getWallet().payments.find((p) => p.name === name);
const spentThisWeek = () => recapOf({ monday: MONDAY, days: days(), entries: getLog(), now: new Date('2026-12-20T20:30:00+01:00') }).spent;

test('a monthly payment that is also a purchase counts once, whichever comes first', async () => {
  // Before its day: it isn't coming any more, and nothing comes off on the day itself
  const w = await withBills();
  assert.deepEqual(cash(), [5000, 4601]);
  await w.buy('2026-12-15', '10:00', 'MUSIKBOX.COM', '99,00 kr.');
  assert.deepEqual([cash(), asked(), billRow('Musikbox').isDone, billRow('Musikbox').buy.name], [[4901, 4601], [], true, 'MUSIKBOX.COM']);
  await w.go('2026-12-18');
  assert.deepEqual(cash(), [4601, 4601], 'the bike came off, and Musikbox did already');
  assert.equal(getWallet().latest.kind, 'fix');
  assert.equal(getWallet().latest.name, 'Bike', 'not the one that took nothing');
  assert.equal(spentThisWeek(), 399);
  // After its day, also with another amount within 1 kr: what I really paid counts
  const x = await withBills();
  await x.go('2026-12-18');
  assert.deepEqual(cash(), [4601, 4601]);
  await x.buy('2026-12-20', '10:00', 'Musikbox Denmark', '99,90 kr.');
  assert.deepEqual([cash(), asked(), spentThisWeek()], [[4600.1, 4600.1], [], 400]);
  // A second one that month is only a purchase
  await x.buy('2026-12-21', '10:00', 'Musikbox', '99 kr');
  assert.deepEqual([cash(), asked()], [[4501.1, 4501.1], []]);
  assert.equal(x.s.get().money.entries.filter((e) => e.bill).length, 1);
});

test('more than 1 kr or 5 days away is another purchase', async () => {
  const w = await withBills();
  await w.buy('2026-12-16', '10:00', 'Musikbox', '100,01 kr.');
  assert.deepEqual([cash(), asked()], [[4599.99, 4500.99], []]);
  await w.buy('2026-12-22', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual([asked(), cash()], [[], [4200.99, 4200.99]]);
  const x = await withBills({ day: '2026-12-10' });
  await x.buy('2026-12-11', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual(asked(), [['Cykelhuset', 'Bike']], '5 days before is close enough');
  const y = await withBills({ day: '2026-12-10' });
  await y.buy('2026-12-10', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual(asked(), [], '6 days is not');
});

test('another store is asked about once, and yes is remembered for next month', async () => {
  const w = await withBills();
  await w.buy('2026-12-15', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual([cash(), asked()], [[4700, 4301], [['Cykelhuset', 'Bike']]], 'never a guess');
  // Offline, the answer counts at once
  w.isOnline = false;
  const [{ buy, bills }] = getBillAsks();
  noteBill(buy.id, bills[0].id);
  assert.deepEqual([cash(), asked()], [[4700, 4601], []]);
  w.isOnline = true;
  await w.go('2026-12-18');
  assert.deepEqual([cash(), asked(), spentThisWeek()], [[4601, 4601], [], 399]);
  assert.deepEqual(w.s.get().money.asks, []);
  // January, by itself. And the store is only known for the bike
  await w.buy('2027-01-14', '10:00', 'CYKELHUSET 123', '300 kr');
  assert.deepEqual([asked(), billRow('Bike').buy.name], [[], 'CYKELHUSET 123']);
  await w.buy('2027-01-17', '10:00', 'Cykelhuset', '99 kr');
  assert.deepEqual(asked(), [['Cykelhuset', 'Musikbox']]);
});

test('no keeps both, and is not asked again about that purchase', async () => {
  const w = await withBills();
  await w.buy('2026-12-15', '10:00', 'Cykelhuset', '300 kr');
  noteBill(getBillAsks()[0].buy.id, 'no');
  await w.go('2026-12-18');
  assert.deepEqual([cash(), asked(), spentThisWeek()], [[4301, 4301], [], 699]);
  // The next purchase is a new question
  await w.buy('2026-12-19', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual(asked(), [['Cykelhuset', 'Bike']]);
});

test('undo takes a match back, also what it remembered', async () => {
  const w = await withBills();
  await w.buy('2026-12-15', '10:00', 'Cykelhuset', '300 kr');
  noteBill(getBillAsks()[0].buy.id, 'fix-bike01-2026-12');
  await w.go('2026-12-18');
  assert.deepEqual(cash(), [4601, 4601]);
  noteBill(billRow('Bike').buy.id, 'no');
  assert.deepEqual([cash(), billRow('Bike').buy, billRow('Bike').isDone], [[4301, 4301], null, true], 'at once');
  await w.sync();
  assert.deepEqual([cash(), asked()], [[4301, 4301], []]);
  await w.buy('2027-01-15', '10:00', 'Cykelhuset', '300 kr');
  assert.deepEqual(asked(), [['Cykelhuset', 'Bike']], 'the store is a question again');
  // Undoing the purchase itself: then the payment counts by itself again
  const x = await withBills();
  await x.buy('2026-12-17', '10:00', 'Musikbox', '99 kr');
  assert.deepEqual(cash(), [4601, 4601]);
  undoEntry(getWallet().latest.id);
  assert.deepEqual(cash(), [4700, 4601], 'it is coming again');
  await x.go('2026-12-18');
  assert.deepEqual([cash(), asked()], [[4601, 4601], []]);
});

test('two payments of the same amount are one question, and two purchases can’t be one payment', async () => {
  const w = await withBills({}, [...BILLS, { id: 'locker', name: 'Locker', amount: 300, day: 15 }]);
  await w.buy('2026-12-15', '10:00', 'Cykelhuset', '300 kr');
  await w.buy('2026-12-15', '12:00', 'Kiosk', '300 kr');
  assert.deepEqual(asked(), [['Cykelhuset', 'Locker', 'Bike'], ['Kiosk', 'Locker', 'Bike']]);
  noteBill(getBillAsks()[0].buy.id, 'fix-bike01-2026-12');
  assert.deepEqual(asked(), [['Kiosk', 'Locker']]);
  // Another browser said the same about the other purchase: the first one stays
  const kiosk = getBillAsks()[0].buy;
  await w.sync();
  w.s.get({ key: KEY, money: JSON.stringify([{ ...kiosk, bill: 'fix-bike01-2026-12' }]) });
  assert.deepEqual(w.s.get().money.entries.filter((e) => e.bill).map((e) => e.name), ['Cykelhuset']);
});

test('a purchase that Revolut changes later comes off once, also with my balance in between', async () => {
  const update = async (w, day, time, from, to) => { w.at(day, time); w.s.post({ title: 'City Bus', body: `🚌 Payment updated from ${from} to ${to}\nEUR balance: 90 €`, time: `${day}T${time}:00+01:00` }); await w.sync(); };
  const w = await withBills({}, []);
  await w.revolut('2026-12-15', '10:00', 'City Bus', '€2');
  assert.equal(cash()[0], 4985);
  await update(w, '2026-12-15', '12:00', '2 €', '5,20 €');
  assert.equal(cash()[0], 4961);
  assert.equal(spentThisWeek(), 39);
  await w.revolut('2026-12-16', '10:00', 'City Bus', '€2');
  w.at('2026-12-16', '11:00');
  setBalance(3000); // the 2 € were gone already
  await w.sync();
  await update(w, '2026-12-17', '12:00', '2 €', '5,20 €');
  assert.equal(cash()[0], 2976);
  await update(w, '2026-12-17', '13:00', '5,20 €', '1 €');
  assert.equal(cash()[0], 3008, '7 of the first 15 kr came back');
  assert.deepEqual(getRevolut().map((b) => [b.currency, b.balance, b.kr]), [['EUR', 90, 672]]);
  assert.equal(revolutTotal().amount, 672);
});

test('Revolut’s balances together, also from an older script', () => {
  assert.equal(revolutTotal([]), null);
  assert.equal(revolutTotal([{ currency: 'PLN', balance: 5 }]), null);
  assert.equal(revolutTotal([{ currency: 'DKK', balance: 345.67, kr: 345.67 }, { currency: 'EUR', balance: 96.3, kr: 719 }, { currency: 'PLN', balance: 5 }]).amount, 1064.67);
});

test('Wallet and Revolut about one purchase, and one in euros, still count once', async () => {
  for (const isWalletFirst of [true, false]) {
    const w = await withBills();
    const both = [() => w.buy('2026-12-16', '10:00', 'CH 4711', '300,00 kr.'), () => w.revolut('2026-12-16', '10:01', 'Cykelhuset', '300 kr.')];
    if (!isWalletFirst) both.reverse();
    await both[0]();
    noteBill(getBillAsks()[0].buy.id, 'fix-bike01-2026-12');
    await w.sync();
    await both[1]();
    assert.deepEqual([cash(), asked(), getWallet().purchases.map((e) => [e.name, e.pays])], [[4700, 4601], [], [['Cykelhuset', 'Bike']]]);
  }
  // Revolut's name is the payment's: no question any more
  const x = await withBills();
  await x.buy('2026-12-18', '10:00', 'MB 4711', '99 kr');
  assert.deepEqual(asked(), [['MB 4711', 'Musikbox']]);
  await x.revolut('2026-12-18', '10:01', 'Musikbox', '99 kr.');
  assert.deepEqual([asked(), cash()], [[], [4601, 4601]]);
  // €13.25 is 99 kr at the day's rate (7.4612). €13.50 is 101: not sure, so it's asked, also with the right name
  const y = await withBills();
  await y.revolut('2026-12-18', '10:00', 'Musikbox', '€13.25');
  assert.deepEqual([asked(), cash(), spentThisWeek()], [[], [4601, 4601], 399]);
  const z = await withBills();
  await z.revolut('2026-12-18', '10:00', 'Musikbox', '€13.50');
  assert.deepEqual([asked(), cash()], [[['Musikbox', 'Musikbox']], [4500, 4500]]);
  noteBill(getBillAsks()[0].buy.id, 'fix-music1-2026-12');
  assert.deepEqual([asked(), cash()], [[], [4599, 4599]]);
});

test('a payment paid around payday comes off the month I paid it in', async () => {
  // Rent is on the 24th, payday is the 23rd. Paid on the 22nd, it is last month's money
  const w = await withBills({}, [{ id: 'rent01', name: 'Rent Street', amount: 1000, day: 24 }]);
  await w.buy('2026-12-22', '10:00', 'Rent Street', '1.000 kr.');
  assert.deepEqual(cash(), [4000, 4000]);
  w.at('2026-12-23', '09:00'); addSalary(20000); await w.sync();
  assert.deepEqual(cash(), [20000, 19000], 'January’s is on 24 January, before the next payday');
  await w.go('2026-12-24');
  assert.deepEqual(cash(), [20000, 19000]);
  // The first of next month, paid on the 28th, has a row to undo it
  const x = await withBills({ day: '2026-12-28' }, [{ id: 'rent01', name: 'Rent Street', amount: 1000, day: 1 }]);
  await x.buy('2026-12-28', '10:00', 'Rent Street', '1.000 kr.');
  assert.deepEqual([cash(), getWallet().payments.map((p) => [p.due, p.isDone])], [[4000, 4000], [['2026-12-01', false], ['2027-01-01', true]]]);
});

test('what is free today is what the script leaves on the day before payday, from any day', async () => {
  for (const autoCut of [true, false]) for (const start of ['2026-12-14', '2026-12-21', '2026-12-23', '2026-12-28', '2027-01-08', '2027-01-24']) for (const isEarly of [false, true]) {
    if (isEarly && start !== '2026-12-21') continue;
    const w = await planned({ day: start, time: '06:30' });
    noteHeist(HEIST.id, { ...HEIST, autoCut, steps: [] });
    setMine('costs', JSON.stringify([...COSTS, { id: 'gym001', name: 'Gym', amount: 200, day: 31 }]));
    await w.sync();
    w.at(start, '10:00');
    if (isEarly || start === '2026-12-23') addSalary(20000); else setBalance(9000);
    await w.sync();
    const { free, coming: bills, next } = getWallet();
    const name = `${start} ${isEarly} ${autoCut}`;
    for (let day = start; day < next; day = addDays(day, 1)) {
      w.at(day, '18:00');
      for (const p of getWallet().coming) if (!autoCut && p.id.startsWith('cut-') && p.due <= day) fundHeist(p.due, p.amount); // on payday, by hand
      await w.sync();
      if (day !== start) assert.equal(getWallet().free, free, `${name}, on ${day}`);
    }
    for (const p of getWallet().coming) notePaid(p); // only what I pay myself is left
    await w.sync();
    assert.deepEqual([getWallet().spendable, getWallet().free, getWallet().coming], [free, free, []], name);
    assert.ok(isEarly ? bills.some((p) => p.id.startsWith('cut-')) : true, name);
  }
});

/* ---------- Energy ---------- */

test('meals around midnight are of the day I logged them, on the ring and in the recap', async () => {
  const w = await world({ time: '08:00' });
  const eat = async (day, time) => {
    w.at(day, time);
    const slot = mealSlot(Date.now()) || 'dinner';
    await w.finish({ id: `meal-${day}-${slot}`, ids: [`meal-${day}-${slot}`], category: 'meal', reward: 20 });
  };
  for (let i = 0; i < 5; i++) for (const time of ['10:59', '14:59', '21:59']) await eat(addDays(MONDAY, i), time);
  assert.equal(character().energy, 100);
  w.at('2026-12-19', '00:01'); // two minutes later is a new day
  assert.equal(character().energy, 50, 'also before a sync');
  await w.sync();
  assert.equal(character().energy, 50);
  await eat('2026-12-19', '00:30'); // breakfast of Saturday, and not dinner of Friday
  await eat('2026-12-19', '12:00');
  w.at('2026-12-19', '23:59');
  assert.equal(character().energy, 75);
  await eat('2026-12-19', '23:59'); // too late to be dinner
  assert.equal(character().energy, 75);
  w.at('2026-12-20', '20:10');
  await w.sync();
  assert.deepEqual(row(recap(), 'meals').rows.map((r) => r.passed), [true, true, true, true, true, false, false]);
  assert.equal(row(recap(), 'meals').passed, true);
  // The script has the same days
  for (const [day, facts] of Object.entries(w.s.get().log.days)) assert.deepEqual(days().days[day].meals, facts.meals, day);
});

/* ---------- Invites ---------- */

test('an invite I’m in on becomes a plan, and counts once for the crew and Respect', async () => {
  const w = await world();
  w.s.post({ from: 'Robin', verdict: 'MISSION | plans | friday at 19 | | Dinner', time: `${MONDAY}T08:00`, app: 'WhatsApp' });
  await w.sync();
  const [invite] = getCached().invites;
  assert.ok(!loadMissions().some((m) => m.id === invite.id));
  w.isOnline = false; // in the metro
  setDecisions({ ...getDecisions(), [invite.id]: { status: 'in', at: new Date().toISOString(), unsent: true, invite } });
  assert.equal(loadMissions().filter((m) => m.id === invite.id).length, 1, 'here at once');
  w.isOnline = true;
  await w.sync();
  assert.equal(loadMissions().filter((m) => m.id === invite.id).length, 1, 'and not twice');
  w.at('2026-12-18', '21:00');
  await w.sync();
  const before = character().respect;
  const plan = w.find('Dinner');
  assert.equal(plan.category, 'plans');
  await w.finish(plan);
  await w.sync();
  assert.equal(character().respect - before, CHARACTER.perPlan);
  w.at('2026-12-20', '20:10');
  await w.sync();
  const week = recap();
  assert.deepEqual([row(week, 'plans').value, row(week, 'plans').passed, week.respect], ['1 plan', RECAP.plans <= 1, CHARACTER.perPlan]);
});

/* ---------- Offline ---------- */

test('what I do offline is sent once, and nothing is lost', async () => {
  const w = await world();
  w.s.post({ reminders: [{ title: 'Pay the phone bill', due: '2026-12-14' }, { title: 'Clean the kitchen', due: '2026-12-14' }] });
  await w.sync();
  w.isOnline = false;
  await w.finish(w.find('phone bill'));
  await w.finish(w.find('kitchen'));
  setBalance(4000);
  await assert.rejects(w.sync());
  const here = { spendable: getWallet().spendable, respect: character().respect, days: days().days };
  assert.equal(here.spendable, 4000);
  w.isOnline = true;
  w.sent.length = 0;
  await w.sync();
  await w.sync();
  assert.equal(w.sent.filter((q) => q.done).length, 1, 'the missions');
  assert.equal(w.sent.filter((q) => q.money).length, 1, 'the money');
  assert.deepEqual({ spendable: getWallet().spendable, respect: character().respect, days: days().days }, here);
  assert.equal(w.s.get().money.entries.length, 1);
});

/* ---------- The same answers ---------- */

test('every day of a busy month, the app and the script say the same', async () => {
  const w = await planned();
  w.s.post({ reminders: [
    { title: 'Pay the phone bill', due: '2026-12-16' }, { title: 'Clean the kitchen', due: '2026-12-15' }, { title: 'Settle the rykker from Musikbox', due: '2026-12-20' },
    { title: 'Return the drill', due: '2026-12-28' }, { title: 'Water the plants' },
  ], events: [{ title: 'Dinner with Robin', start: '2026-12-19T19:00', end: '2026-12-19T22:00' }] });
  for (let day = MONDAY, i = 0; i < 30; i++, day = addDays(day, 1)) {
    w.at(day, '12:00');
    await w.sync();
    if (i % 4 === 1 && boss().kind === 'active') await w.finish(boss().mission);
    if (day === '2026-12-23') { addSalary(20000); await w.sync(); }
    const script = w.s.get();
    assert.equal(starLevel(), script.stars, `stars on ${day}`);
    const now = boss();
    assert.equal(now.kind === 'active' ? 'picked' : now.kind === 'quiet' ? undefined : now.kind, script.boss?.status, `the boss on ${day}`);
    const mine = days().days;
    for (const [d, { sleep, ...facts }] of Object.entries(script.log.days)) {
      for (const key of ['missions', 'plans', 'pay', 'paylate', 'gym', 'boss', 'bossKind']) assert.equal(mine[d]?.[key] || 0, facts[key] || 0, `${key} of ${d} on ${day}`);
    }
    const heist = getHeists()[0];
    assert.equal(getHeistNow()?.take, script.money.entries.length ? scriptTake(w.s, script.money.entries, heist.id) : 0, `the take on ${day}`);
    const week = script.weeks[mondayOf(day)];
    assert.equal(starsOf(mondayOf(day), script.weeks).start, week.start);
  }
});
