// Loan sharks: the real app modules on one side, the real Code.gs on the other. Every name and amount here is made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import vm from 'node:vm';
import { KEY, server } from './server.mjs';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const { CHARACTER, SHARK } = await import('../js/config.js');
const { collect, dayOf } = await import('../js/character.js');
const { loadLog, loadMissions, wantedLevel } = await import('../js/missions.js');
const { heat, reasonText } = await import('../js/wanted.js');
const { kr, nameOf, amountOf } = await import('../js/money.js');
const S = await import('../js/shark.js');
const W = await import('../js/wallet.js');
const { allDone, complete, isDone, openGame, undo } = await import('../js/store.js');
const { connect, getSlept, noteChange, noteHeist, noteShark, setMine, sync } = await import('../js/sync.js');
const { sharkChanges, sharkProblem } = await import('../js/settings-heists.js').catch(() => ({}));

const MONDAY = '2026-12-14';
const PAYDAY = '2026-12-23';
const FIN = { name: 'Bluefin Finance', owed: 8000, fee: 2, instalment: 400, day: 26, auto: true, extra: 1000, created: `${MONDAY}T05:30:00.000Z`, promises: {} };
const JOB = { id: 'rome0001', name: 'The Rome Job', target: 12000, deadline: '2027-06-10', cut: 2000, autoCut: true, created: `${MONDAY}T05:30:00.000Z`, steps: [{ id: 'visa0001', title: 'Renew the passport', due: '2026-12-30' }] };

async function world({ balance = 20000, sharks = { fin00001: FIN }, heist = null, costs = null, mails = [] } = {}) {
  mock.timers.reset();
  saved.clear();
  const moment = (d, t) => Date.parse(`${d}T${t}:00${d < '2027-03-28' ? '+01:00' : '+02:00'}`);
  const s = server({ mails, now: moment(MONDAY, '06:30') });
  mock.timers.enable({ apis: ['Date'], now: moment(MONDAY, '06:30') });
  globalThis.fetch = async (address) => ({ json: async () => s.get(Object.fromEntries(new URL(address).searchParams)) });
  openGame('live');
  await connect({ url: 'https://script.google.com/macros/s/made-up/exec', key: KEY });
  openGame('live');
  await sync();
  W.setBalance(balance);
  if (costs) setMine('costs', JSON.stringify(costs));
  if (heist) noteHeist(heist.id, heist);
  for (const [id, shark] of Object.entries(sharks)) noteShark(id, shark);
  await sync();
  const w = {
    s,
    async at(d, t = '09:00') { const ms = moment(d, t); s.later(ms - s.context.Date.now()); mock.timers.setTime(ms); s.context.refresh(); await sync(); w.agree(`${d} ${t}`); },
    async buy(store, amount) { s.post({ store, amount: String(amount), time: new Date().toISOString() }); await sync(); },
    now: (id = 'fin00001') => W.getSharkNow(id),
    cash: () => W.getWallet().spendable,
    missions: () => loadMissions().filter((m) => !W.isMoot(m)),
    find: (id) => w.missions().find((m) => m.id === id),
    async finish(id) { const m = w.find(id); if (m.shark.kind === 'hit') W.payPromise(m); else W.payInstalment(id); complete(m); noteChange(id); await sync(); },
    async undo(id) { W.undoHit(id).filter(isDone).forEach((one) => { undo(one); noteChange(one); }); await sync(); },
    days: () => collect({ log: loadLog(), done: allDone(), slept: getSlept(), today: dayOf(Date.now()), hits: W.getHitDays() }).days,
    // The app and the script say the same: what is left, the stars, and the days with a hit
    agree(when) {
      const answer = s.get({ key: KEY });
      for (const shark of W.getSharks()) {
        s.context.entries = answer.money.entries;
        s.context.shark = shark;
        assert.equal(S.rawLeft(W.getLog(), shark), vm.runInContext('owedNow_(entries, shark)', s.context), `left, ${when}`);
      }
      assert.equal(answer.stars, wantedLevel(w.missions()), `stars, ${when}`);
      const local = W.getHitDays();
      for (const [day, facts] of Object.entries(answer.log.days)) assert.deepEqual([facts.hit || 0, facts.free || 0], [local[day]?.hit || 0, local[day]?.free || 0], `${day}, ${when}`);
    },
  };
  w.agree('at the start');
  return w;
}

test('one hit: my cash and his health go down, and so does the fee', async () => {
  const w = await world();
  assert.deepEqual([w.now().left, w.now().percent, w.now().blocks, w.now().fee], [8000, 100, 20, 160]);
  const id = W.hitShark('fin00001', 2000);
  for (const when of ['before the script has it', 'after']) {
    const now = w.now();
    assert.deepEqual([w.cash(), now.left, now.total, now.percent, now.blocks, now.fee, now.feeBefore], [18000, 6000, 8000, 75, 15, 120, 160], when);
    await sync();
  }
  w.agree('after a hit');
  assert.deepEqual(S.hitNow(W.getShark('fin00001'), W.getLog(), [id]), { amount: 2000, count: 1, left: 6000, total: 8000, before: 20, after: 15, percent: 75, less: 40 });
  const [day] = Object.values(W.getHitDays());
  W.hitShark('fin00001', 100);
  assert.deepEqual([day, Object.values(W.getHitDays())], [{ hit: 1 }, [{ hit: 1 }]], 'once a day');
  assert.equal(w.days()[MONDAY].hit, 1);
  assert.equal(nameOf(W.getLog().find((e) => e.id === id)), 'Hit on Bluefin Finance');
});

test('his health is never full after a hit, and never empty before the last', () => {
  assert.deepEqual([[8000, 8000], [7990, 8000], [5, 8000], [0, 8000]].map(([left, total]) => Object.values(S.healthOf(left, total))), [[100, 20], [99, 19], [1, 1], [0, 0]]);
});

test('a purchase at his name is a hit by itself, also in another spelling, and another store isn’t', async () => {
  const w = await world();
  await w.buy('BLUEFIN FINANCE A/S', 500);
  await w.buy('Musikbox', 500);
  assert.deepEqual([w.now().left, w.cash()], [7500, 19000]);
  w.agree('after a purchase');
});

test('a double report: logged by hand and a purchase, in both orders, counts once', async () => {
  for (const byHandFirst of [true, false]) {
    const w = await world();
    const byHand = async () => { W.hitShark('fin00001', 750); await sync(); };
    if (byHandFirst) await byHand();
    else await w.buy('Bluefin Finance', 750);
    await w.at('2026-12-16');
    if (byHandFirst) await w.buy('Bluefin Finance', 750);
    else await byHand();
    await sync();
    assert.deepEqual([w.now().left, w.cash(), w.now().hits.length], [7250, 19250, 1], byHandFirst ? 'by hand first' : 'the purchase first');
    w.agree('after a double report');
    // Undo gives back both, also when two reports were one hit
    await w.undo(w.now().hits[0].id);
    assert.deepEqual([w.now().left, w.cash()], [8000, 20000], 'undone');
    w.agree('undone');
  }
});

test('more than 3 days apart they are two hits', async () => {
  const w = await world();
  W.hitShark('fin00001', 750);
  await sync();
  await w.at('2026-12-19');
  await w.buy('Bluefin Finance', 750);
  assert.deepEqual([w.now().left, w.cash()], [6500, 18500]);
});

test('unsure: the same amount at another name is a question, and Yes counts it once', async () => {
  const w = await world();
  W.hitShark('fin00001', 750);
  await sync();
  await w.buy('NKB Payments', 750);
  assert.deepEqual([w.now().left, w.cash()], [7250, 18500], 'both count until I say so');
  const [ask] = W.getBillAsks();
  assert.equal(ask.bills[0].name, 'Bluefin Finance');
  W.noteBill(ask.buy.id, ask.bills[0].id);
  assert.deepEqual([w.now().left, w.cash()], [7250, 19250]);
  await sync();
  assert.deepEqual([w.now().left, w.cash(), W.getBillAsks().length], [7250, 19250, 0]);
});

test('undo gives back the money and his health', async () => {
  const w = await world();
  const id = W.hitShark('fin00001', 1200);
  await sync();
  await w.undo(id);
  assert.deepEqual([w.now().left, w.cash(), w.now().percent], [8000, 20000, 100]);
  assert.equal(w.days()[MONDAY]?.hit, undefined);
  await w.buy('Bluefin Finance', 300);
  await w.undo(w.now().hits[0].id);
  assert.deepEqual([w.now().left, w.cash()], [8000, 20000], 'a purchase too');
  w.agree('undone');
});

test('a corrected debt: only the number changes, and what I paid stays paid', async () => {
  const w = await world();
  W.hitShark('fin00001', 2000);
  W.correctOwed('fin00001', 6500);
  assert.deepEqual([w.now().left, w.now().total, w.cash(), w.now().hits.length], [6500, 8500, 18000, 1]);
  await sync();
  w.agree('corrected');
  await w.undo(w.now().latest.id);
  assert.equal(w.now().left, 6000);
});

test('the instalment lowers what I owe, its fee only my cash', async () => {
  const w = await world();
  await w.at('2026-12-25');
  assert.equal(w.now().left, 8000);
  await w.at('2026-12-26');
  assert.deepEqual([w.now().left, w.cash()], [7600, 20000 - 560]);
  await w.at('2027-01-26');
  assert.deepEqual([w.now().left, w.cash()], [7200, 20000 - 560 - 552]);
  assert.equal(w.now().missed.length, 0);
  const inst = W.getLog().find((e) => e.kind === 'inst');
  assert.equal(amountOf(inst), `−${kr(560)}`);
});

test('the instalment in both places counts once, also when it’s a purchase', async () => {
  for (const amount of [400, 560]) {
    const w = await world({ costs: [{ id: 'loan1', name: 'Bluefin Finance', amount, day: 26, since: '2026-12-01' }] });
    assert.equal(W.getWallet().coming.filter((p) => p.name.includes('Bluefin')).length, 0, 'payday is before the 26th');
    await w.at('2026-12-26');
    assert.deepEqual([w.now().left, w.cash()], [7600, 19440], `${amount} in the monthly payments`);
    assert.equal(W.getWallet().payments.filter((p) => p.name.includes('Bluefin')).length, 1);
    await w.buy('Bluefin Finance', 560);
    assert.deepEqual([w.now().left, w.cash()], [7600, 19440], 'and as a purchase');
    w.agree('both places');
  }
});

test('free after bills has the instalment and its fee, not the extra hit', async () => {
  const w = await world();
  await w.at(PAYDAY);
  W.addSalary(20000);
  await sync();
  const { coming, free, spendable } = W.getWallet();
  assert.deepEqual(coming.map((p) => [p.amount, p.due]), [[560, '2026-12-26']]);
  assert.equal(free, spendable - 560);
  W.sayOnPayday('fin00001', PAYDAY, 1000);
  assert.equal(W.getWallet().free, spendable - 560, 'also once I said yes');
  await sync();
  await w.at('2026-12-26');
  assert.equal(W.getWallet().free, spendable - 560, 'it doesn’t change on the day itself');
});

test('the last hit is bigger than the debt: only what is left comes off, and he’s gone', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, owed: 900 } }, heist: JOB });
  const id = W.hitShark('fin00001', 5000);
  assert.deepEqual([w.now().left, w.cash()], [0, 19100]);
  await sync();
  w.agree('at 0');
  assert.deepEqual([W.getAlive().length, w.days()[MONDAY]], [0, { ...w.days()[MONDAY], hit: 1, free: 1 }]);
  assert.deepEqual({ ...S.freeNow(W.getShark('fin00001'), W.getLog()), day: undefined }, { paid: 900, months: 1, saved: 18 + 10 + 2, day: undefined });
  await w.at('2026-12-27');
  assert.equal(w.cash(), 19100 - 2000, 'no instalment any more. My heist got its cut');
  await w.undo(id);
  assert.equal(W.getAlive().length, 1, 'an undo brings him back');
});

test('the last instalment is only the rest', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, owed: 700, extra: 0 } } });
  await w.at('2026-12-26');
  await w.at('2027-01-26');
  assert.deepEqual([w.now().left, w.cash()], [0, 20000 - 414 - 306]);
  assert.equal(W.getAlive().length, 0);
});

test('two sharks: each has its own hits, and my heist waits for both', async () => {
  const w = await world({ heist: JOB, sharks: { fin00001: { ...FIN, owed: 1000 }, reef0001: { ...FIN, name: 'Reef Credit', owed: 3000, fee: 0, day: 5, created: `${MONDAY}T05:31:00.000Z` } } });
  await w.buy('Reef Credit', 500);
  W.hitShark('fin00001', 1000);
  await sync();
  assert.deepEqual([w.now('fin00001').left, w.now('reef0001').left, w.now('reef0001').fee], [0, 2500, 0]);
  assert.deepEqual([W.getAlive().map((s) => s.name), W.getHeistNow().isPaused], [['Reef Credit'], true]);
  w.agree('two');
  W.hitShark('reef0001', 2500);
  await sync();
  assert.equal(W.getHeistNow().isPaused, false);
});

test('my heist is paused: no cut, not behind, nothing to fund, and its prep stays. Then it goes on', async () => {
  const w = await world({ heist: JOB });
  await w.at(PAYDAY);
  assert.equal(W.cutOnPayday({ from: PAYDAY, at: new Date().toISOString(), amount: 20000 }), null);
  await w.at('2026-12-28');
  let now = W.getHeistNow();
  assert.deepEqual([now.take, now.isPaused, now.onTrack, now.toFund], [0, true, true, null]);
  assert.ok(w.s.get({ key: KEY }).missions.concat(w.s.get({ key: KEY }).upcoming).some((m) => m.title === 'Renew the passport'));
  assert.ok(!W.getWallet().coming.some((p) => p.name.includes('Rome')));
  W.hitShark('fin00001', w.now().left);
  await sync();
  now = W.getHeistNow();
  assert.deepEqual([now.isPaused, now.onTrack, now.take], [false, true, 0], 'the payday he took isn’t missed');
  const payday = W.getWallet().next;
  await w.at(payday);
  assert.equal(W.getHeistNow().take, 2000, 'the next payday is my heist’s again');
});

test('a missed instalment: 2 stars from the day after, one more after 7 days, and paying late clears them at once', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, auto: false } } });
  const id = 'inst-fin00001-2026-12';
  await w.at('2026-12-26');
  assert.equal(wantedLevel(w.missions()), 0, 'on the day itself');
  assert.deepEqual([w.now().left, w.now().open.length], [8000, 1]);
  const stars = [];
  for (const day of ['2026-12-27', '2027-01-01', '2027-01-02', '2027-01-08']) { await w.at(day); stars.push(wantedLevel(w.missions())); }
  assert.deepEqual(stars, [2, 2, 3, 3]);
  assert.deepEqual(S.whyText(w.now(), '2027-01-08'), ['You missed 400 kr on the 26th']);
  assert.match(reasonText(heat(w.missions()).list[0]), /You missed 400 kr on the 26th/);
  // HIT HIM with that amount pays it
  assert.equal(W.hitShark('fin00001', 560), id);
  assert.equal(wantedLevel(w.missions()), 0, 'at once');
  await sync();
  assert.deepEqual([w.now().left, w.cash(), w.now().missed.length], [7600, 19440, 0]);
  w.agree('paid late');
  await w.undo(id);
  assert.equal(wantedLevel(w.missions()), 3, 'undone');
});

test('one that goes by itself is paid on its day, unless I say that it failed', async () => {
  const w = await world();
  await w.at('2026-12-26');
  assert.equal(w.now().left, 7600);
  await w.undo('inst-fin00001-2026-12');
  assert.deepEqual([w.now().left, w.cash()], [8000, 20000]);
  await w.at('2026-12-27');
  assert.equal(wantedLevel(w.missions()), 2);
  assert.equal(w.now().left, 8000, 'the script doesn’t pay it again');
  await w.finish('inst-fin00001-2026-12');
  assert.deepEqual([wantedLevel(w.missions()), w.now().left, w.cash()], [0, 7600, 19440]);
  w.agree('paid after it failed');
  await w.at('2026-12-28');
  await w.at('2027-01-26');
  assert.equal(w.now().left, 7200);
});

test('an email says that the instalment failed, and a later one that it was paid', async () => {
  const mails = [];
  const w = await world({ mails });
  await w.at('2026-12-26');
  assert.equal(w.now().left, 7600);
  const from = 'Bluefin Finance <noreply@bluefin.example>';
  mails.push({ id: 'f1', thread: 'f', day: '2026-12-26', at: '10:00', from, subject: 'Payment failed', body: 'We could not charge 560 kr.' });
  await w.at('2026-12-27', '12:00');
  assert.deepEqual([w.now().left, w.cash(), wantedLevel(w.missions())], [8000, 20000, 2]);
  assert.equal(w.missions().filter((m) => m.title.includes('Bluefin')).length, 1, 'not the email’s own mission too');
  mails.push({ id: 'f2', thread: 'g', day: '2026-12-27', at: '15:00', from, subject: 'Payment received', body: 'Thank you, we have received your payment of 560 kr.' });
  await w.at('2026-12-27', '18:00');
  assert.deepEqual([w.now().left, w.cash(), wantedLevel(w.missions())], [7600, 19440, 0]);
});

test('just having the debt gives no stars', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, instalment: 0, extra: 0 } } });
  await w.at('2027-02-20');
  assert.equal(wantedLevel(w.missions()), 0);
  assert.equal(w.now().end, '');
});

test('payday: the question, yes, and a star after 3 days without the hit. "Not this month" clears it and moves the end', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, owed: 5000 } } });
  assert.equal(W.getPaydayAsk(), null, 'not before payday');
  await w.at(PAYDAY);
  const ask = W.getPaydayAsk();
  assert.deepEqual([ask.payday, ask.amount], [PAYDAY, 1000]);
  W.sayOnPayday('fin00001', PAYDAY, 1000);
  assert.equal(W.getPaydayAsk(), null);
  await sync();
  assert.deepEqual([w.now().left, w.cash()], [5000, 20000], 'it only counts once I’ve paid it');
  const stars = [];
  for (const day of ['2026-12-26', '2026-12-27', '2027-01-08']) { await w.at(day); stars.push(wantedLevel(w.missions())); }
  assert.deepEqual(stars, [0, 1, 1]);
  assert.deepEqual(S.whyText(w.now(), '2027-01-08'), ['You said 1,000 kr on payday']);
  const { from, to } = W.sayOnPayday('fin00001', PAYDAY, 0);
  assert.notEqual(from, to);
  assert.equal(wantedLevel(w.missions()), 0, 'at once');
  await sync();
  w.agree('skipped');
  assert.equal(W.getPaydayAsk(), null, 'and it isn’t asked again');
});

test('the hit I promised, paid: by its mission, by hand, or as a purchase', async () => {
  for (const how of ['mission', 'by hand', 'purchase']) {
    const w = await world();
    await w.at(PAYDAY);
    W.sayOnPayday('fin00001', PAYDAY, 1000);
    await sync();
    const id = `hit-fin00001-${PAYDAY}`;
    if (how === 'mission') await w.finish(id);
    else if (how === 'by hand') { W.hitShark('fin00001', 900); await sync(); } else await w.buy('Bluefin Finance', 1000);
    const paid = how === 'by hand' ? 900 : 1000;
    assert.deepEqual([w.now().left, w.cash(), w.now().waiting.length], [8000 - paid, 20000 - paid, 0], how);
    await w.at('2026-12-30');
    assert.equal(wantedLevel(w.missions()), 0, how);
  }
});

test('the plan: past hits, then every hit until 0, and it comes true', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, owed: 3000 } } });
  const first = w.now().plan;
  assert.deepEqual(first.hits.map((h) => [h.day, h.amount, h.kind, h.isFinal]).slice(0, 2), [[PAYDAY, 1000, 'extra', false], ['2026-12-26', 400, 'inst', false]]);
  assert.equal(first.hits.reduce((sum, h) => sum + h.amount, 0), 3000);
  assert.deepEqual(first.hits.map((h) => h.isFinal).slice(-1), [true]);
  // Live it: pay every payday what he asks
  for (const { day, kind, amount } of first.hits) {
    await w.at(day);
    if (kind !== 'extra') continue;
    const ask = W.getPaydayAsk();
    assert.deepEqual([ask.payday, ask.amount], [day, amount]);
    W.sayOnPayday('fin00001', day, amount);
    await sync();
    W.hitShark('fin00001', amount);
    await sync();
  }
  assert.equal(w.now().left, 0);
  assert.equal(dayOf(w.now().hits.at(-1).at), first.end);
});

test('a plan that never ends has no month, and one far away has its year', () => {
  assert.equal(S.planOf({ ...FIN, id: 'x', since: MONDAY, instalment: 0, extra: 0 }, [], MONDAY).end, null);
  assert.equal(S.monthText('2027-03-26', MONDAY), 'MARCH');
  assert.equal(S.monthText('2028-04-26', MONDAY), 'APRIL 2028');
});

test('the big moments: once per browser, hits together, DEBT FREE after the last hit', async () => {
  const w = await world({ sharks: { fin00001: { ...FIN, owed: 1000 } } });
  const next = (seen) => S.sharkMoment({ sharks: W.getSharks(), entries: W.getLog(), seen, today: dayOf(new Date()) });
  let { moment, seen } = next(null);
  assert.equal(moment, null);
  const a = W.hitShark('fin00001', 100);
  const b = W.hitShark('fin00001', 900);
  ({ moment, seen } = next(seen));
  assert.deepEqual([moment.kind, moment.ids.sort()], ['hit', [a, b].sort()]);
  ({ moment, seen } = next(seen));
  assert.equal(moment.kind, 'free');
  ({ moment, seen } = next(seen));
  assert.equal(moment, null);
  await sync();
  await w.undo(b);
  ({ moment, seen } = next(seen));
  assert.equal(moment, null);
  W.hitShark('fin00001', 900);
  ({ moment, seen } = next(seen));
  assert.equal(moment.kind, 'hit');
  assert.equal(next(seen).moment.kind, 'free', 'at 0 again');
});

test('an instalment that failed, and that I paid later, is a DIRECT HIT again', async () => {
  const w = await world();
  const next = (seen) => S.sharkMoment({ sharks: W.getSharks(), entries: W.getLog(), seen, today: dayOf(new Date()) });
  const id = 'inst-fin00001-2026-12';
  let { seen } = next(null);
  await w.at('2026-12-26');
  let moment;
  ({ moment, seen } = next(seen));
  assert.deepEqual(moment.ids, [id]);
  await w.undo(id);
  ({ moment, seen } = next(seen));
  assert.equal(moment, null);
  await w.finish(id);
  assert.deepEqual(next(seen).moment.ids, [id]);
});

test('+5 Respect for a day with a hit, +25 at 0, and a tick on its mission gives nothing more', async () => {
  const { sharkRespect } = await import('../js/character.js');
  assert.deepEqual([CHARACTER.perHit, CHARACTER.perFree, sharkRespect({ hit: 1 }), sharkRespect({ hit: 1, free: 1 }), sharkRespect({})], [5, 25, 5, 30, 0]);
  const w = await world();
  await w.at(PAYDAY);
  W.sayOnPayday('fin00001', PAYDAY, 1000);
  await sync();
  await w.finish(`hit-fin00001-${PAYDAY}`);
  const { pay = 0, paylate = 0, hit } = w.days()[PAYDAY];
  assert.deepEqual([pay, paylate, hit], [0, 0, 1]);
});

test('the same numbers in the app and the script', () => {
  const code = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
  const number = (name) => Number(code.match(new RegExp(`const ${name} = (\\d+)`))[1]);
  assert.deepEqual([number('MAX_SHARKS'), number('HIT_DAYS'), number('REOPEN_DAYS')], [SHARK.most, SHARK.hitDays, SHARK.reopenDays]);
});

test('nothing about him is in a log, also not in checkSetup', async () => {
  const w = await world();
  W.hitShark('fin00001', 1234);
  await sync();
  w.s.context.checkSetup();
  assert.doesNotMatch(w.s.logged(), /Bluefin|1234|1,234/);
});

test('HEISTS in the settings: what is wrong, and what changed', { skip: !sharkChanges && 'needs a page' }, () => {
  const { owed, created, promises, ...rest } = FIN;
  const typed = { id: 'a', left: 8000, ...rest };
  const at = (more) => sharkProblem([{ ...typed, ...more }])?.field ?? null;
  assert.deepEqual([{}, { name: '' }, { left: null }, { left: 0 }, { fee: NaN }, { fee: 60 }, { instalment: NaN }, { extra: NaN }].map(at), [null, 'name', 'owed', 'owed', 'fee', 'fee', 'instalment', 'extra']);
  assert.deepEqual(sharkChanges([typed], [typed]), []);
  assert.deepEqual(sharkChanges([], [typed]), [['a', { gone: true }, null]]);
  assert.deepEqual(sharkChanges([{ ...typed, left: 7000 }], [typed]), [['a', null, 7000]]);
  const [[, changed, left]] = sharkChanges([{ ...typed, extra: 500 }], [typed], { saved: () => ({ ...FIN, promises: { [PAYDAY]: { amount: 1 } } }) });
  assert.deepEqual([changed.extra, changed.promises[PAYDAY].amount, left], [500, 1, null], 'what I said on payday stays');
  const [[, made]] = sharkChanges([typed], [], { now: 0 });
  assert.deepEqual([made.owed, made.created], [8000, '1970-01-01T00:00:00.000Z']);
});
