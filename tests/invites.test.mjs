// Tests for js/invites.js: plans from messages as job offers. Every name, place and amount here is made up.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true } });

const {
  acceptedHere, appOf, chipsOf, clashOf, decide, dueInvites, isExpired, loadInvites, maybeAgain, missionOf, seenKey, undecide, withDecisions,
} = await import('../js/invites.js');

const TODAY = '2026-12-14'; // a Monday
const invite = (more = {}) => ({
  id: 'chat-dinner', title: 'Dinner at Café Noir', from: 'Robin', app: 'WhatsApp', via: 'WhatsApp · Robin',
  date: '2026-12-18', time: '19:00', place: 'Café Noir', address: 'Café Noir', lat: null, lng: null, area: null,
  cost: null, amount: null, tip: null, at: `${TODAY}T08:00:00.000Z`, received: TODAY, status: 'new', askAt: null, ...more,
});
const at = (day, time) => Date.parse(`${day}T${time}:00+01:00`); // Copenhagen in winter

test('a maybe comes back the next day at 10:00, in Copenhagen', () => {
  assert.equal(maybeAgain(`${TODAY}T08:00:00.000Z`), '2026-12-15T09:00:00.000Z');
  assert.equal(maybeAgain('2026-12-14T23:30:00.000Z'), '2026-12-16T09:00:00.000Z', '00:30 on Tuesday is Tuesday');
  assert.equal(maybeAgain('2026-07-01T08:00:00.000Z'), '2026-07-02T08:00:00.000Z', 'summer time');
  const maybe = withDecisions([invite()], { 'chat-dinner': { status: 'maybe', at: `${TODAY}T08:00:00.000Z` } }, TODAY)[0];
  assert.deepEqual([maybe.status, maybe.askAt], ['maybe', '2026-12-15T09:00:00.000Z']);
  const due = (now, seen = []) => dueInvites([maybe], now, seen).length;
  assert.equal(due(at(TODAY, '12:00')), 0, 'not again today');
  assert.equal(due(at('2026-12-15', '09:59')), 0);
  assert.equal(due(at('2026-12-15', '10:00')), 1);
  assert.equal(due(at('2026-12-15', '10:00'), [seenKey(maybe)]), 0, 'skipped');
  // A new one is due at once, until I skip it
  assert.equal(dueInvites([invite()], at(TODAY, '09:00'), []).length, 1);
  assert.equal(dueInvites([invite()], at(TODAY, '09:00'), [seenKey(invite())]).length, 0);
  // Skipping a maybe once doesn't hide it the next time it comes back
  assert.notEqual(seenKey(maybe), seenKey({ ...maybe, askAt: '2026-12-16T09:00:00.000Z' }));
});

test('in and pass leave the job offers, and new and maybe stay, soonest first', () => {
  const list = [invite(), invite({ id: 'chat-games', title: 'Board games', date: '2026-12-15', time: null }), invite({ id: 'chat-sauna', title: 'Sauna', date: null })];
  const decided = (decisions) => withDecisions(list, decisions, TODAY).map((i) => `${i.title} ${i.status}`);
  assert.deepEqual(decided({}), ['Board games new', 'Dinner at Café Noir new', 'Sauna new']);
  assert.deepEqual(decided({ 'chat-dinner': { status: 'in', at: '' }, 'chat-sauna': { status: 'pass', at: '' } }), ['Board games new']);
  assert.deepEqual(decided({ 'chat-games': { status: 'maybe', at: `${TODAY}T08:00:00.000Z` } }), ['Board games maybe', 'Dinner at Café Noir new', 'Sauna new']);
  // Undo brings back one that the script's list doesn't have any more
  assert.deepEqual(withDecisions([], { 'chat-dinner': { status: 'new', at: '', invite: invite() } }, TODAY).map((i) => i.title), ['Dinner at Café Noir']);
});

test('an invite expires after its day, or a week after it came', () => {
  assert.equal(isExpired(invite(), '2026-12-18'), false);
  assert.equal(isExpired(invite(), '2026-12-19'), true);
  assert.equal(isExpired(invite({ date: null }), '2026-12-20'), false);
  assert.equal(isExpired(invite({ date: null }), '2026-12-21'), true);
  assert.deepEqual(withDecisions([invite()], {}, '2026-12-19'), []);
  assert.equal(missionOf(invite(), '2026-12-19'), null, 'and I can’t be in on it any more');
});

test('I’m in: a plan like any other, upcoming until its day', () => {
  const m = missionOf(invite(), TODAY);
  assert.deepEqual(
    [m.id, m.category, m.dueDate, m.activeFrom, m.time, m.chapter, m.place, m.address, m.source, m.via, m.overdue],
    ['chat-dinner', 'plans', '2026-12-18', '2026-12-18', '19:00', 'evening', 'Café Noir', 'Café Noir', 'chat', 'WhatsApp · Robin', false],
  );
  assert.equal(missionOf(invite({ date: '2026-12-22' }), TODAY), null, 'more than a week away comes later');
  assert.equal(missionOf(invite({ date: null, time: null }), TODAY).chapter, 'anytime');
});

test('clashes with a trip, work, or something within two hours', () => {
  const missions = [
    { id: 'gym', title: 'Leg day', category: 'gym', dueDate: '2026-12-18', time: '18:00' },
    { id: 'lunch', title: 'A proper lunch', category: 'meal', dueDate: '2026-12-18', time: '19:00' },
    { id: 'shift', title: 'Clock in', category: 'work', dueDate: TODAY, time: '09:00', shift: { from: '09:00', to: '17:00' } },
  ];
  const trips = [{ place: 'Rome', from: '2026-12-20', to: '2026-12-23' }];
  const shifts = { from: '09:00', to: '17:00', days: ['2026-12-15', '2026-12-16'] };
  const clash = (more) => clashOf(invite(more), { missions, trips, shifts });
  assert.equal(clash(), 'Leg day', 'an hour apart');
  assert.equal(clash({ time: '20:30' }), null, 'two and a half hours later');
  assert.equal(clash({ time: '16:01' }), 'Leg day');
  assert.equal(clash({ time: '15:59' }), null);
  assert.equal(clash({ date: '2026-12-21', time: null }), 'Trip to Rome', 'a trip, also without a time');
  assert.equal(clash({ date: '2026-12-15', time: '12:00' }), 'Work');
  assert.equal(clash({ date: '2026-12-15', time: '17:00' }), null, 'after work');
  assert.equal(clash({ date: TODAY, time: '13:00' }), 'Work', 'today’s "Clock in"');
  assert.equal(clash({ date: '2026-12-16', time: null }), null, 'a working day, but no time');
  assert.equal(clash({ date: null }), null);
  assert.equal(clashOf(invite({ id: 'gym' }), { missions }), null, 'not with itself');
  assert.equal(clashOf(invite({ date: '2026-12-15', time: '12:00' }), { shifts: { from: '09:00', days: ['2026-12-15'] } }), 'Work', 'an older script without `to`');
});

test('the chips only when they apply', () => {
  assert.deepEqual(chipsOf(invite(), null), [{ kind: 'respect', text: '+6 Respect' }]);
  assert.deepEqual(chipsOf(invite({ amount: 250 }), 'Leg day'), [
    { kind: 'clash', text: 'Clashes: Leg day' }, { kind: 'respect', text: '+6 Respect' }, { kind: 'cost', text: '~ −250 kr' },
  ]);
  assert.deepEqual(chipsOf(invite({ amount: 0 }), null).map((c) => c.kind), ['respect']);
});

test('the app it came in has its colour and link, or none', () => {
  assert.deepEqual(appOf(invite()), { label: 'WhatsApp', color: '#25d366', link: 'whatsapp://' });
  assert.equal(appOf(invite({ app: 'messages' })).link, 'sms:');
  const other = appOf(invite({ app: 'Carrier pigeon' }));
  assert.deepEqual([other.label, other.link], ['Carrier pigeon', null]);
  assert.deepEqual([appOf(invite({ app: null })).label, appOf(invite({ app: null })).link], ['Message', null]);
});

test('what I decide offline waits, and Undo puts it back', () => {
  localStorage.setItem('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'k' }));
  const now = new Date(at(TODAY, '09:00'));
  localStorage.setItem('missions.cache.v1', JSON.stringify({ at: 0, missions: [], upcoming: [], invites: [invite({ date: TODAY })], trips: [] }));
  assert.deepEqual(loadInvites(now).map((i) => i.id), ['chat-dinner']);
  const token = decide(loadInvites(now)[0], 'in', now);
  const waiting = JSON.parse(localStorage.getItem('missions.invites.v1'));
  assert.deepEqual([waiting['chat-dinner'].status, waiting['chat-dinner'].unsent], ['in', true]);
  assert.deepEqual(loadInvites(now), []);
  assert.deepEqual(acceptedHere(now).missions.map((m) => [m.id, m.category]), [['chat-dinner', 'plans']], 'a mission at once');
  undecide(token);
  assert.deepEqual(acceptedHere(now).missions, []);
  assert.deepEqual(loadInvites(now).map((i) => i.status), ['new']);
  // Once the script has it, the mission comes from the script, not twice
  decide(loadInvites(now)[0], 'in', now);
  localStorage.setItem('missions.cache.v1', JSON.stringify({ at: 0, missions: [{ id: 'chat-dinner', title: 'Dinner at Café Noir' }], upcoming: [], invites: [], trips: [] }));
  assert.deepEqual(acceptedHere(now).missions, []);
});
