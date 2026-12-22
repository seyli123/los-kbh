// Tests for money to and from friends: MobilePay, requests, ticking off, and money I'm waiting for. The real Code.gs, and
// js/friends.js with js/wallet.js on top. Every name and amount is made up. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { KEY, NOW, TODAY, server } from './server.mjs';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });
const { amountOf, changesBetween, friendText, nameOf, overview } = await import('../js/money.js');
const { addSalary, getLog, getWallet, needsFriendScript, noteFriend, noteSent, setBalance, undoEntry } = await import('../js/wallet.js');
const { askKey, askLater, dontAsk, getFriendAsks } = await import('../js/friends.js');
const { connect, getCached, sync } = await import('../js/sync.js');
const { openGame } = await import('../js/store.js');
beforeEach(() => { saved.clear(); mock.timers.reset(); });

// It's 09:00 in Copenhagen
const at = (time) => `${TODAY}T${time}:00+01:00`;
const mobilePay = (s, body, { time = at('08:50'), title = 'MobilePay' } = {}) => s.post({ title, body, time, app: 'MobilePay' });
const entriesOf = (s, kind) => s.get().money.entries.filter((e) => e.kind === kind && !e.undone);
const remind = (s, ...titles) => s.post({ reminders: titles.map((title) => (typeof title === 'string' ? { title, due: `${TODAY}T00:00:00+01:00`, created: `${TODAY}T07:00:00+01:00` } : title)) });
const isDoneIn = (s, title) => { const answer = s.get(); return Boolean(answer.done[answer.missions.concat(answer.upcoming).find((m) => m.title === title).id]); };

test('money in from MobilePay, in Danish and English, with the amount before or after kr', () => {
  const cases = [
    ['Du har modtaget 345,00 kr. fra Robin', 345, 'Robin'],
    ['Du har modtaget kr. 1.250,50 fra Robin Eksempel', 1250.5, 'Robin Eksempel'],
    ['Du har modtaget 1 250 kr fra Robin.', 1250, 'Robin'],
    ['Robin har sendt dig 85 kr.', 85, 'Robin'],
    ['Robin Eksempel har netop sendt dig 85,50 kr. Tak for mad', 85.5, 'Robin Eksempel'],
    ['Robin har overført 85 kr. til dig', 85, 'Robin'],
    ['Robin har overført 85 kr.', 85, 'Robin'],
    ['85 kr. modtaget fra Robin', 85, 'Robin'],
    ['You received DKK 85.00 from Robin', 85, 'Robin'],
    ['You’ve received 1,250 kr from Robin', 1250, 'Robin'],
    ['Robin sent you 85 kr', 85, 'Robin'],
    ['Robin sent DKK 85 to you', 85, 'Robin'],
    ['Received 85 kr', 85, undefined],
    ['Robin har betalt din anmodning på 85 kr.', 85, 'Robin'],
    ['Du har modtaget 85 kr. fra Robin\n“Husk tilbud, 200 kr. rabat”', 85, 'Robin'],
    ['Du har modtaget 85 kr. fra Åse Ørsted-Østergård', 85, 'Åse Ørsted-Østergård'],
  ];
  for (const [body, amount, name] of cases) {
    const s = server();
    assert.deepEqual(mobilePay(s, body), { ok: true, got: amount, isNew: true }, body);
    const [got] = entriesOf(s, 'got');
    assert.deepEqual([got.amount, got.name, got.via], [amount, name, 'mobilepay'], body);
    assert.doesNotMatch(JSON.stringify([...s.props]), /mad|Husk|modtaget|received/, 'the text is never kept');
  }
  // The name, or the amount, in the title
  for (const [title, body] of [['Robin', 'Har sendt dig 85 kr.'], ['Du har modtaget 85 kr.', 'Fra Robin'], ['Penge modtaget', 'Robin har sendt dig 85 kr.']]) {
    const s = server();
    mobilePay(s, body, { title });
    assert.deepEqual(entriesOf(s, 'got').map((e) => [e.amount, e.name]), [[85, 'Robin']], title);
  }
});

test('requests, reminders, failures, offers and money I send are never money in', () => {
  for (const body of [
    'Robin anmoder om 140 kr.', 'Du har modtaget en anmodning om 140 kr. fra Robin', 'Robin requests 140 kr', 'Robin has requested DKK 140 from you',
    'Påmindelse: Robin har sendt dig 140 kr.', 'Reminder: you received 140 kr', 'Husk at betale 140 kr. til Robin',
    'Betalingen på 140 kr. fra Robin mislykkedes', 'Robin har sendt dig 140 kr.\nOverførslen blev annulleret', 'Payment of 140 kr from Robin failed', 'The 140 kr you received was cancelled',
    'Du har modtaget et tilbud: spar 140 kr.', 'Få 140 kr. i rabat', 'You received a gift card worth 140 kr', 'Win up to 140 kr',
    'Du har sendt 140 kr. til Robin', 'Du har overført 140 kr. til Robin', 'You sent 140 kr to Robin', 'You’ve sent Robin 140 kr', 'Robin har modtaget 140 kr. fra dig',
    'Robin received 140 kr from you', 'Robin has received your payment of 140 kr', 'Betaling til Robin: 140 kr.', '140 kr. sendt til Robin', 'Din anmodning på 140 kr. er sendt til Robin', 'Robin har afvist din anmodning på 140 kr.',
    'Du har modtaget en besked fra Robin', 'Du har modtaget 12 EUR fra Robin', '',
  ]) {
    const s = server();
    const answer = mobilePay(s, body);
    assert.equal(answer.ok, true, body);
    assert.equal(answer.got, undefined, body);
    assert.deepEqual(entriesOf(s, 'got'), [], body);
  }
});

test('the same money counts once, and not again after an undo', () => {
  const s = server();
  const body = 'Du har modtaget 85 kr. fra Robin';
  mobilePay(s, body);
  for (const time of [at('08:50'), at('08:52')]) assert.equal(mobilePay(s, body, { time }).isNew, false);
  assert.equal(mobilePay(s, 'Robin har sendt dig 85 kr.', { time: at('08:51') }).isNew, false, 'in other words');
  const [got] = entriesOf(s, 'got');
  s.get({ key: KEY, money: JSON.stringify([{ ...got, undone: true }]) });
  assert.equal(mobilePay(s, body).isNew, false);
  assert.deepEqual(entriesOf(s, 'got'), []);
  assert.equal(mobilePay(s, body, { time: at('08:57') }).isNew, true, 'later, it is new money');
  assert.equal(mobilePay(s, 'Du har modtaget 85 kr. fra Alex', { time: at('08:57') }).isNew, true, 'and so is another friend');
});

test('only the app MobilePay is read this way, and what is wrong is refused', () => {
  const s = server();
  assert.deepEqual(s.post({ title: 'MobilePay', body: 'Du har modtaget 85 kr. fra Robin', time: at('08:50') }), { ok: true, ignored: true }, 'without app it is Revolut');
  assert.equal(s.post({ title: 'MobilePay', body: 'Paid 85 kr. at MobilePay', time: at('08:51'), app: 'Revolut' }).store, 'MobilePay');
  assert.equal(mobilePay(s, 5).error, 'refused');
  assert.equal(mobilePay(s, 'a'.repeat(3000)).error, 'refused');
  assert.equal(s.post({ body: 'x', app: 'MobilePay' }, { key: 'wrong' }).error, 'unauthorized');
  assert.deepEqual(entriesOf(s, 'got'), []);
});

test('checkSetup says how many were not understood, without any text', () => {
  const s = server();
  s.context.checkSetup();
  assert.match(s.logged(), /MobilePay: nothing yet/);
  mobilePay(s, 'Du har modtaget 85 kr. fra Robin');
  mobilePay(s, 'Robin anmoder om 140 kr.');
  mobilePay(s, 'Du har sendt 47 kr. til Robin');
  mobilePay(s, 'Noget helt andet med 46 kr.');
  mobilePay(s, 'Du har modtaget 45 kr. fra Robin. Husk det nu', { time: at('08:55') });
  mobilePay(s, 'Hej');
  s.context.checkSetup();
  assert.match(s.logged(), /MobilePay: money in 1 time and 1 request this week, 4 notifications ignored \(2 had an amount but weren’t understood\), last at 08:55/);
  assert.match(s.logged(), /Messages: no missions yet/, 'a request is not a message');
  assert.doesNotMatch(s.logged().split('MobilePay: money')[1].split('\n')[0], /Robin|85|140|4[5-7]|andet/);
});

test('a request is a payment mission for today', () => {
  for (const [body, title] of [['Robin anmoder om 140 kr.', 'Pay Robin 140 kr'], ['Robin Eksempel har anmodet dig om 1.140,50 kr.', 'Pay Robin Eksempel 1140,50 kr'], ['Robin requests 140 kr', 'Pay Robin 140 kr'],
    ['Du har modtaget en anmodning om 140 kr. fra Robin', 'Pay Robin 140 kr'], ['Robin sent you a request for DKK 140', 'Pay Robin 140 kr'], ['Anmodning om 140 kr.', 'Pay 140 kr on MobilePay']]) {
    const s = server();
    assert.deepEqual(mobilePay(s, body), { ok: true, mission: title, isNew: true }, body);
    const [mission, ...more] = s.get().missions;
    assert.deepEqual(more, []);
    assert.deepEqual([mission.title, mission.category, mission.dueDate, mission.payment, mission.overdue], [title, 'bill', TODAY, true, false]);
    assert.equal(mission.friend.amount, mission.amount);
  }
  const s = server();
  mobilePay(s, 'Robin anmoder om 140 kr.');
  assert.equal(mobilePay(s, 'Robin anmoder om 140 kr.', { time: at('08:55') }).isNew, false);
  s.later(3 * 86400000);
  assert.equal(mobilePay(s, 'Påmindelse: Robin anmoder om 140 kr.', { time: null }).isNew, false, 'a reminder of it');
  assert.equal(mobilePay(s, 'Robin anmoder om 140 kr.', { time: null }).isNew, true, 'a new one');
  // Cancelled, or my own: no mission
  for (const body of ['Robin har annulleret anmodningen på 130 kr.', 'Du har anmodet Robin om 130 kr.', 'You requested 130 kr from Robin']) assert.equal(mobilePay(s, body, { time: null }).ignored, true, body);
  // A purchase in a shop with that name is something else
  s.post({ store: 'Robin', amount: '140 kr' });
  assert.equal(entriesOf(s, 'clear').length, 0);
});

test('which missions are about paying a person', () => {
  const friend = (title, prepare = () => {}) => { const s = server(); prepare(s); remind(s, title); return s.get().missions[0].friend; };
  const cases = {
    'Pay back the loan 900 kr': [900, ''], 'Pay Robin 140 kr': [140, 'Robin'], 'Pay Robin back 1.200 kr': [1200, 'Robin'], 'Send 140 kr to Robin': [140, 'Robin'],
    'Betal Robin 140 kr': [140, 'Robin'], 'Overfør 140,50 kr til Robin': [140.5, 'Robin'], 'Betal lånet tilbage 1 900 kr': [1900, ''], 'Jeg skylder Robin 140 kr': [140, 'Robin'],
    'MobilePay Robin 140 kr': [140, 'Robin'], 'Pay mom 200 kr': [200, ''], 'Pay Robin 140 kr for the electricity bill': [140, 'Robin'],
  };
  for (const [title, [amount, name]] of Object.entries(cases)) assert.deepEqual({ ...friend(title) }, { amount, name }, title);
  for (const title of ['Pay Robin', 'Pay rent 5000 kr', 'Betal elregning 400 kr', 'Pay the phone bill 199 kr', 'Pay parking 50 kr', 'Betal faktura 300 kr til Nordfirma', 'Renew subscription 99 kr',
    'Get 345 kr from Robin', 'Buy a gift for Robin 200 kr', 'Pay Robin 20 €', 'Pay Robin 140 kr or 150 kr']) assert.equal(friend(title), null, title);
  assert.equal(friend('Pay Musikbox 99 kr', (s) => s.post({ store: 'MUSIKBOX.COM', amount: '99 kr', time: at('08:10') })), null, 'a store I paid before');
});

test('no question for a monthly payment, a bill from an email, or a failed subscription', () => {
  const s = server({ mails: [
    { id: 'm1', from: 'Musikbox <hej@musikbox.example>', subject: 'Payment failed', body: 'Your payment of 99 kr for Musikbox failed. Please update your card.', day: TODAY, at: '07:00' },
    { id: 'm2', from: 'Nordlys <faktura@nordlys.example>', subject: 'Faktura fra Nordlys', body: `Beløb: 500 kr. Forfaldsdato: 15. december 2026. Skal betales senest 15. december 2026.`, day: TODAY, at: '07:00' },
  ] });
  s.context.scanMail_();
  s.later(8 * 86400000); // to the days before payday
  s.get({ key: KEY, costs: JSON.stringify([{ id: 'robin01', name: 'Pay Robin 500 kr', amount: 500, day: null }]) });
  const missions = s.get().missions;
  assert.ok(missions.some((m) => m.id.startsWith('pay-')) && missions.some((m) => m.id.startsWith('mail-')));
  for (const m of missions) assert.equal(m.friend, null, m.title);
});

test('money that comes in finishes the reminder about it, only for exactly that amount', () => {
  for (const title of ['Check that 345 kr arrived', 'Get 345 kr from Robin', 'Tjek om de 345 kr er kommet', 'Få 345 kr af Robin', 'Get my 345 kr back', 'Robin owes me 345 kr', 'Robin skylder mig 345 kr',
    'Ask Robin for 345 kr', 'Did Robin send 345 kr?', 'Expect 345 kr from Robin', 'Vent på 345 kr fra Robin']) {
    const s = server();
    remind(s, title);
    mobilePay(s, 'Du har modtaget 344 kr. fra Robin', { time: at('08:40') });
    assert.equal(isDoneIn(s, title), false, title);
    assert.equal(mobilePay(s, 'Du har modtaget 345 kr. fra Robin').finished, title);
    assert.equal(isDoneIn(s, title), true, title);
    // The phone completes it too
    assert.equal(remind(s, title).completeReminders.length, 1);
  }
  for (const title of ['Pay Robin 345 kr', 'Buy a jacket 345 kr', 'Get 345 kr from the ATM', 'Check that I paid Robin 345 kr']) {
    const s = server();
    remind(s, title);
    assert.equal(mobilePay(s, 'Du har modtaget 345 kr. fra Robin').finished, undefined, title);
  }
});

test('one amount finishes one reminder, and never a guess', () => {
  const s = server();
  remind(s, 'Get 345 kr from Robin', 'Get 345 kr from Alex');
  mobilePay(s, 'Du har modtaget 345 kr. fra Kim');
  assert.deepEqual([isDoneIn(s, 'Get 345 kr from Robin'), isDoneIn(s, 'Get 345 kr from Alex')], [false, false]);
  mobilePay(s, 'Du har modtaget 345 kr. fra Alex Eksempel', { time: at('08:55') });
  assert.equal(isDoneIn(s, 'Get 345 kr from Alex'), true);
  // The first 345 kr now has only one left that fits
  assert.equal(isDoneIn(s, 'Get 345 kr from Robin'), true);
  // One that I made after the money came is about other money
  const t = server();
  mobilePay(t, 'Du har modtaget 345 kr. fra Robin');
  t.later(86400000);
  remind(t, { title: 'Get 345 kr from Robin', due: '2026-12-16T00:00:00+01:00', created: '2026-12-15T08:00:00+01:00' });
  assert.equal(isDoneIn(t, 'Get 345 kr from Robin'), false);
  // But one from this morning, that the phone only sent later, isn't
  const u = server();
  mobilePay(u, 'Du har modtaget 345 kr. fra Robin');
  remind(u, 'Get 345 kr from Robin');
  assert.equal(isDoneIn(u, 'Get 345 kr from Robin'), true);
  // Open again, it isn't finished by the same money
  const { missions } = u.get();
  u.get({ key: KEY, undone: missions[0].id });
  assert.equal(isDoneIn(u, 'Get 345 kr from Robin'), false);
});

/* ---------- The app on top ---------- */

const entry = (kind, amount, time, more) => ({ id: `${kind}-${time}`, kind, amount, at: `${TODAY}T${time}:00Z`, ...more });
test('what it does to my cash, and how it is written', () => {
  const list = [entry('set', 1000, '08:00'), entry('got', 345, '09:00', { name: 'Robin' }), entry('buy', 100, '09:30', { name: 'Bakery' }), entry('sent', 140, '10:00')];
  const w = overview({ entries: list }, TODAY);
  assert.equal(w.spendable, 1105);
  assert.deepEqual(w.purchases.map((e) => e.kind), ['sent', 'buy', 'got']);
  assert.deepEqual([amountOf(list[1]), friendText(list[1]), nameOf(list[1])], ['+345 kr', 'from Robin', 'From Robin']);
  assert.deepEqual([amountOf(list[3]), friendText(list[3])], ['−140 kr', 'to a friend']);
  assert.deepEqual(changesBetween(list.slice(0, 1), list).deltas, [345, -100, -140]);
  assert.equal(overview({ entries: [...list, entry('set', 500, '11:00')] }, TODAY).spendable, 500, 'after Correct it, it is in there');
  assert.equal(overview({ entries: [...list, entry('salary', 9000, '11:00', { from: TODAY })] }, TODAY).spendable, 9105, 'a salary counts from the start of payday, like with purchases');
  assert.equal(overview({ entries: [...list, entry('salary', 9000, '11:00')] }, TODAY).spendable, 9000, 'one that came early counts from that moment');
});

// The real app modules and the real script, with one clock
async function world({ isOlder = false } = {}) {
  mock.timers.enable({ apis: ['Date'], now: NOW });
  const w = { s: server(), isOlder, later(ms) { w.s.later(ms); mock.timers.tick(ms); } };
  globalThis.fetch = async (address) => {
    const answer = w.s.get(Object.fromEntries(new URL(address).searchParams));
    if (w.isOlder) delete answer.money.friends;
    return { json: async () => answer };
  };
  openGame('live');
  await connect({ url: 'https://script.google.com/macros/s/made-up/exec', key: KEY });
  openGame('live');
  await sync();
  return w;
}

test('MobilePay, by hand, ticking off, Undo, Correct it and the salary, all the way through', async () => {
  const w = await world();
  setBalance(1000);
  await sync();
  w.later(120000);
  mobilePay(w.s, 'Du har modtaget 345 kr. fra Robin', { time: null });
  await sync();
  assert.equal(getWallet().spendable, 1345);
  noteFriend('sent', 72, 'Alex');
  noteFriend('got', 10, '');
  assert.equal(getWallet().spendable, 1283, 'at once');
  await sync();
  assert.equal(getWallet().spendable, 1283, 'and the same from the script');
  assert.deepEqual(entriesOf(w.s, 'sent').map((e) => [e.amount, e.name]), [[72, 'Alex']]);

  // Finishing it asks, and Yes takes it off once
  mobilePay(w.s, 'Robin anmoder om 140 kr.', { time: null });
  await sync();
  const mission = getCached().missions.find((m) => m.friend);
  askLater(mission);
  assert.deepEqual(Object.keys(getFriendAsks()), [mission.id]);
  assert.match(askKey(mission.id, getFriendAsks()[mission.id]), /^friend-chat-/);
  noteSent({ id: mission.id, ...mission.friend });
  noteSent({ id: mission.id, ...mission.friend });
  dontAsk([mission.id]);
  assert.deepEqual(getFriendAsks(), {});
  await sync();
  assert.equal(getWallet().spendable, 1143);
  undoEntry(`sent-${mission.id}`);
  await sync();
  assert.equal(getWallet().spendable, 1283);
  noteSent({ id: mission.id, ...mission.friend }); // finished again
  await sync();
  assert.equal(getWallet().spendable, 1143);

  // Undo of money in
  undoEntry(getLog().find((e) => e.via === 'mobilepay').id);
  await sync();
  assert.equal(getWallet().spendable, 798);

  // The same notification again after Correct it changes nothing
  w.later(60000);
  setBalance(5000);
  await sync();
  w.later(60000);
  mobilePay(w.s, 'Du har modtaget 345 kr. fra Robin', { time: new Date(NOW + 120000).toISOString() });
  await sync();
  assert.equal(getWallet().spendable, 5000);
  addSalary(9000);
  await sync();
  assert.equal(getWallet().spendable, 9000);
});

test('money by hand finishes a reminder too, and an older script gets nothing it would forget', async () => {
  const w = await world({ isOlder: true });
  setBalance(1000);
  w.later(60000);
  noteFriend('got', 345, 'Robin');
  await sync();
  assert.equal(needsFriendScript(), true);
  assert.equal(entriesOf(w.s, 'got').length, 0);
  assert.equal(getWallet().spendable, 1345, 'it is here meanwhile');
  remind(w.s, 'Check that 345 kr arrived');
  w.isOlder = false;
  await sync(); // hears that the script is new
  await sync();
  assert.equal(needsFriendScript(), false);
  assert.equal(entriesOf(w.s, 'got').length, 1);
  assert.equal(getWallet().spendable, 1345);
  assert.equal(isDoneIn(w.s, 'Check that 345 kr arrived'), true);
});
