// Tests for js/missions.js. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
const { CATEGORIES, LOOKUP, MAP } = await import('../js/config.js');
const { icon } = await import('../js/icons.js');
const {
  byChapter, canWait, countLeft, countdown, currentTrip, dayLabel, homeLookup, homeSpot, iconOf, inOffice, inSafehouse, isLate, isLocked, leaveText, loadMissions, mapTitle, nextPlan, nextShift, noticeOffice, wantedLevel, whenWhere,
} = await import('../js/missions.js');
const { complete, drop, openGame } = await import('../js/store.js');

const overdue = (id, category) => ({ id, category, overdue: true, reward: 100 });

test('an overdue debt counts double, up to 5 stars', () => {
  assert.equal(wantedLevel([overdue('a', 'bill')]), 1);
  assert.equal(wantedLevel([overdue('a', 'bill'), overdue('b', 'debt')]), 3);
  assert.equal(wantedLevel([{ ...overdue('b', 'debt'), overdue: false }]), 0);
  assert.equal(wantedLevel(['b', 'c', 'd'].map((id) => overdue(id, 'debt'))), 5);
  complete(overdue('b', 'debt'));
  assert.equal(wantedLevel([overdue('a', 'bill'), overdue('b', 'debt')]), 1);
});

test('every category has its own label, colour and icon', () => {
  for (const [name, category] of Object.entries(CATEGORIES)) {
    assert.ok(category.label && category.color && category.reward >= (name === 'meal' ? 50 : 150), name);
    if (category.icon !== 'star') assert.notEqual(icon(category.icon), icon('star'), `${name} has no icon`);
  }
});

/* ---------- Real missions, as the last sync left them ---------- */

const HOME = 'Eksempelvej 1, 3. tv, 1000 København K'; // made up
const mission = (id, more) => ({ id, aliases: [], title: id, category: 'other', chapter: 'anytime', time: null, place: null, address: null, reward: null, overdue: false, dueDate: null, ...more });
const synced = (missions, upcoming = [], home = HOME, trips = []) => {
  saved.clear();
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'x', key: 'y' }));
  saved.set('missions.cache.v1', JSON.stringify({ at: 0, missions, upcoming, trips }));
  if (home) saved.set('missions.home.v1', JSON.stringify({ address: home }));
  openGame('live');
};
const on = (day, work) => {
  mock.timers.enable({ apis: ['Date'], now: new Date(`${day}T10:00:00`) });
  try { return work(); } finally { mock.timers.reset(); }
};
const titles = (list) => list.map((m) => m.title);

test('missions without a location are in the safehouse', () => {
  synced([
    mission('bill', { category: 'bill', dueDate: '2026-12-16' }),
    mission('online', { place: 'Online', time: '10:00', chapter: 'morning' }),
    mission('debt', { category: 'debt', overdue: true, dueDate: '2026-12-10' }),
    mission('plan', { category: 'plans' }),
    mission('haircut', { category: 'barber', address: 'Eksempelgade 2, 1000 København K', place: 'Salon' }),
  ], [mission('drinks', { category: 'plans', dueDate: '2026-12-18', time: '20:00' })]);
  on('2026-12-14', () => {
    const missions = loadMissions();
    const find = (title) => missions.find((m) => m.title === title);
    assert.equal(whenWhere(find('bill')), 'Due Wed 16 Dec · At home');
    assert.equal(whenWhere(find('online')), '10:00 · Online');
    assert.equal(whenWhere(find('plan')), 'Any time today · No place yet');
    assert.equal(find('haircut').atHome, false, 'nobody knows the address yet, but it is not at home');
    assert.deepEqual(titles(inSafehouse(missions)), ['debt', 'online', 'bill', 'plan', 'drinks'], 'overdue first, upcoming last');
    assert.equal(countLeft(missions), 5);
    complete(find('debt'));
    assert.deepEqual(titles(inSafehouse(loadMissions())), ['online', 'bill', 'plan', 'drinks']);
  });
});

test('only what is really done at home or on the phone says "At home"', () => {
  const today = { dueDate: '2026-12-14' };
  const atHome = {
    bill: { category: 'bill' }, debt: { category: 'debt' }, subscription: { category: 'subscription' }, 'failed payment': { payment: true },
    'Reply to Robin': { source: 'chat' }, 'Svar senest fredag': { source: 'email' }, 'Clean the kitchen': { category: 'home' }, 'Wash the towels': { category: 'laundry' },
  };
  const nowhere = {
    'Football match': { category: 'gym', source: 'calendar', time: '18:00' }, 'Public holiday': { source: 'calendar' }, 'Buy a present': { source: 'reminder' },
    'A proper lunch': { category: 'meal' }, Haircut: { category: 'barber' }, 'Replying machine': {}, 'Book the hotel': { payment: true, heist: 'The Rome Job', source: 'heist' },
  };
  const unknown = { Dinner: { category: 'plans' }, 'Pension talk': { category: 'appointment' } };
  synced(Object.entries({ ...atHome, ...nowhere, ...unknown }).map(([title, more]) => mission(title, { ...today, ...more })));
  on('2026-12-14', () => {
    const missions = loadMissions();
    const find = (title) => missions.find((m) => m.title === title);
    for (const title of Object.keys(atHome)) assert.deepEqual([find(title).place, whenWhere(find(title))], ['At home', 'Any time today · At home'], title);
    for (const title of Object.keys(nowhere)) assert.deepEqual([find(title).place, whenWhere(find(title))], [null, find(title).time || 'Any time today'], title);
    for (const title of Object.keys(unknown)) assert.equal(whenWhere(find(title)), 'Any time today · No place yet', title);
    // "From anywhere" on the card is only for those too
    for (const title of Object.keys(atHome)) assert.equal(find(title).anywhere, true, title);
    for (const m of loadMissions().filter((x) => !(x.title in atHome))) assert.equal(m.anywhere, false, m.title);
    // Only the label: on the map they are all still in the safehouse
    assert.equal(inSafehouse(missions).length, missions.length);
  });
});

test('one that is still to come, without a place or a time, is only its day', () => {
  synced([], [mission('Autumn holiday', { source: 'calendar', dueDate: '2026-12-18', activeFrom: '2026-12-18' })]);
  on('2026-12-14', () => {
    const [m] = loadMissions();
    assert.deepEqual([m.upcoming, countdown(m), whenWhere(m)], [true, 'Fri 18 Dec', '']);
  });
});

test('the title of the map follows where it opens', () => {
  const lisbon = { lat: 38.72, lng: -9.14 };
  const now = { place: 'Lisbon', isNow: true };
  assert.equal(mapTitle(lisbon, now), 'Lisbon');
  assert.equal(mapTitle(lisbon, null), 'Out of town');
  assert.equal(mapTitle(lisbon, { ...now, isNow: false }), 'Out of town', 'a trip that is still to come');
  // Copenhagen has its image: without GPS, at home, and on the edge of the box, also during a trip
  const { south, north, west, east } = LOOKUP.box;
  for (const spot of [null, undefined, LOOKUP.center, { lat: south, lng: west }, { lat: north, lng: east }, { lng: MAP.fallbackCenter[0], lat: MAP.fallbackCenter[1] }]) {
    assert.equal(mapTitle(spot, now), null);
    assert.equal(mapTitle(spot, null), null);
  }
  for (const spot of [{ lat: south - 0.01, lng: west }, { lat: north + 0.01, lng: west }, { lat: south, lng: west - 0.01 }, { lat: south, lng: east + 0.01 }]) assert.equal(mapTitle(spot, null), 'Out of town');
  // With a trip as the script sends it
  synced([], [], HOME, [{ place: 'Lisbon', from: '2026-12-13', to: '2026-12-16' }]);
  assert.equal(on('2026-12-14', () => mapTitle(lisbon, currentTrip())), 'Lisbon');
  assert.equal(on('2026-12-12', () => mapTitle(lisbon, currentTrip())), 'Out of town');
  assert.equal(on('2026-12-17', () => mapTitle(lisbon, currentTrip())), 'Out of town');
});

test('the safehouse is where the home address is found, without the floor', () => {
  synced([], [], '');
  assert.equal(homeLookup(), null);
  assert.equal(homeSpot(), null);
  synced([]);
  assert.equal(homeLookup(), 'Eksempelvej 1, 1000 København K');
  assert.equal(homeSpot(), null);
  saved.set('missions.places.v1', JSON.stringify({ 'eksempelvej 1, 1000 københavn k': { lat: 55.6, lng: 12.5, area: 'Indre By' } }));
  assert.equal(homeSpot().lat, 55.6);
});

test('an upcoming plan counts down, and becomes a normal mission on its day', () => {
  // Synced once; the phone is offline after that.
  synced([], [mission('dinner', { category: 'plans', time: '18:30', chapter: 'evening', dueDate: '2026-12-25', area: 'Amager' })]);
  const see = (day) => on(day, () => {
    const [m] = loadMissions();
    if (!m) return null;
    return [byChapter([m])[0].id, m.upcoming ? `${dayLabel(m)} | ${countdown(m)}` : 'normal', whenWhere(m), countLeft([m])];
  });
  assert.deepEqual(see('2026-12-18'), ['upcoming', '25 Dec | Fri 25 Dec', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-21'), ['upcoming', 'Fri | Fri 25 Dec', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-24'), ['upcoming', 'Fri | Tomorrow', '18:30 · Amager', 0]);
  assert.deepEqual(see('2026-12-25'), ['evening', 'normal', '18:30 · Amager', 1]);
  assert.equal(see('2026-12-26'), null);
});

test('a bill is active before its day, and only the next of what repeats shows', () => {
  synced([], [
    mission('rent', { category: 'bill', source: 'reminder', time: '10:00', chapter: 'morning', dueDate: '2026-12-19', activeFrom: '2026-12-16' }),
    ...['17', '15', '16'].map((d) => mission(`gym ${d}`, { category: 'gym', time: '07:00', dueDate: `2026-12-${d}`, activeFrom: `2026-12-${d}`, series: 'g' })),
    mission('milk', { source: 'reminder', dueDate: '2026-12-15', activeFrom: '2026-12-15' }),
  ]);
  const see = (day) => on(day, () => loadMissions().map((m) => `${m.title}${m.upcoming ? ' later' : ''}`).sort().join());
  assert.equal(see('2026-12-14'), 'gym 15 later,milk later,rent later');
  assert.equal(see('2026-12-15'), 'gym 15,gym 16 later,milk,rent later');
  assert.equal(see('2026-12-16'), 'gym 16,gym 17 later,milk,rent', 'also offline');
  on('2026-12-16', () => {
    const rent = loadMissions().find((m) => m.title === 'rent');
    assert.deepEqual([whenWhere(rent), rent.chapter], ['Due Sat 19 Dec · At home', 'anytime']);
  });
});

test('work without a place is at the office, once that is on the map', () => {
  const OFFICE = 'Eksempelgade 2, 1000 København K'; // made up
  const work = (id, more) => mission(id, { category: 'work', time: '10:00', chapter: 'morning', dueDate: '2026-12-14', ...more });
  const list = [
    work('sync'), work('later', { dueDate: '2026-12-16', activeFrom: '2026-12-16' }), work('room', { address: 'Room 4', place: 'Room 4' }),
    work('there', { address: OFFICE, place: OFFICE }), work('client', { address: 'Eksempelvej 9, 2100 København Ø' }), mission('milk'),
  ];
  synced(list.filter((m) => m.id !== 'later'), [list[1]]);
  on('2026-12-14', () => {
    assert.deepEqual(titles(inOffice(loadMissions())), [], 'no office yet');
    assert.ok(titles(inSafehouse(loadMissions())).includes('sync'));
    saved.set('missions.office.v1', JSON.stringify({ address: OFFICE }));
    saved.set('missions.places.v1', JSON.stringify({ [OFFICE.toLowerCase()]: { lat: 55.68, lng: 12.58, area: 'Indre By' }, 'room 4': { retryAt: Date.now() + 1e9 } }));
    const missions = loadMissions();
    assert.deepEqual(titles(inOffice(missions)).sort(), ['later', 'room', 'sync', 'there']);
    assert.equal(titles(inOffice(missions)).at(-1), 'later');
    assert.deepEqual(titles(inSafehouse(missions)), ['milk']);
    assert.equal(whenWhere(missions.find((m) => m.title === 'sync')), '10:00 · At the office');
  });
});

test('the next plan is the first one that is not finished, within 7 days', () => {
  const plan = (id, dueDate, time) => mission(id, { category: 'plans', dueDate, time });
  const see = (day) => on(day, () => { const p = nextPlan(loadMissions()); return p && `${p.title} ${p.day}`; });
  synced([mission('undated', { category: 'plans' })], [
    plan('late', '2026-12-20', '21:00'), plan('early', '2026-12-20', '12:00'), plan('far', '2026-12-28', '12:00'),
    mission('gym', { category: 'gym', dueDate: '2026-12-19' }),
  ]);
  assert.equal(see('2026-12-12'), null);
  assert.equal(see('2026-12-13'), 'early Sun 20 Dec');
  assert.equal(see('2026-12-19'), 'early Tomorrow');
  assert.equal(see('2026-12-20'), 'early Today');
  on('2026-12-20', () => complete({ id: 'early', category: 'plans', reward: 1 }));
  assert.equal(see('2026-12-20'), 'late Today');
  assert.equal(see('2026-12-21'), 'far Mon 28 Dec');
});

test('the upcoming chapter is the last one, in order of date', () => {
  synced([mission('today')], [
    mission('later', { dueDate: '2026-12-19', time: '09:00' }), mission('evening', { dueDate: '2026-12-16', time: '20:00' }),
    mission('morning', { dueDate: '2026-12-16', time: '08:00' }),
  ]);
  const chapters = on('2026-12-14', () => byChapter(loadMissions()));
  assert.deepEqual(chapters.map((c) => [c.id, titles(c.missions).join()]), [['anytime', 'today'], ['upcoming', 'morning,evening,later']]);
});

test('cold cases come last, raise no stars unless it is a debt, and disappear when dropped', () => {
  const old = { overdue: true, cold: true, chapter: 'cold', dueDate: '2026-11-01' };
  synced([mission('photos', old), mission('debt', { ...old, category: 'debt' }), mission('kitchen', { overdue: true, dueDate: '2026-12-10' })],
    [mission('drinks', { category: 'plans', dueDate: '2026-12-18' })]);
  on('2026-12-14', () => {
    const missions = loadMissions();
    assert.deepEqual(byChapter(missions).map((c) => [c.id, titles(c.missions).join()]), [['heat', 'kitchen'], ['upcoming', 'drinks'], ['cold', 'photos,debt']]);
    assert.equal(wantedLevel(missions), 3, 'only the debt, and one more because it is old');
    assert.deepEqual(titles(missions.filter(isLate)), ['debt', 'kitchen']);
    drop('photos');
    assert.deepEqual(titles(loadMissions()), ['debt', 'kitchen', 'drinks']);
  });
});

test('the demo has a safehouse and something upcoming too', () => {
  saved.clear();
  openGame('demo');
  const missions = loadMissions();
  assert.ok(homeSpot());
  assert.ok(inSafehouse(missions).some((m) => m.overdue) && inSafehouse(missions).some((m) => m.upcoming));
  assert.equal(wantedLevel(missions), 3); // so the demo has the police lights and the WANTED card
});

/* ---------- Flights and trips ---------- */

const AIRPORT = { lat: 55.62956, lng: 12.64942, area: 'Kastrup', place: 'Copenhagen Airport' };
const flight = (more) => mission('flight', { category: 'travel', time: '14:30', chapter: 'afternoon', dueDate: '2026-12-14', travel: { mode: 'flight', departs: true, number: 'SK 1234', to: 'Rome' }, ...AIRPORT, ...more });
const atHome = () => saved.set('missions.places.v1', JSON.stringify({ 'eksempelvej 1, 1000 københavn k': { lat: 55.68, lng: 12.57, area: 'Indre By' } }));

test('a flight is at the time I have to leave home', () => {
  synced([flight()]);
  atHome();
  on('2026-12-14', () => {
    const [m] = loadMissions();
    // 7.5 km in a straight line: 33 minutes, and 2 hours at the airport
    assert.deepEqual([m.time, m.chapter, leaveText(m), m.leave.departs, whenWhere(m)], ['11:55', 'morning', 'Leave home by 11:55', '14:30', 'Leave home by 11:55 · Kastrup']);
  });
});

test('without a home address, or from far away, it is the time to be at the airport', () => {
  synced([flight()], [], '');
  on('2026-12-14', () => assert.equal(leaveText(loadMissions()[0]), 'At the airport by 12:30'));
  synced([flight({ lat: null, lng: null, area: null, place: 'Rome' })]);
  atHome();
  on('2026-12-14', () => {
    const [m] = loadMissions();
    assert.equal(leaveText(m), 'At the airport by 12:30');
    assert.equal(m.atHome, false, 'it does not leave from the safehouse');
  });
});

test('a flight in the night is a mission the evening before', () => {
  for (const list of [[[flight({ time: '01:30', dueDate: '2026-12-15' })], []], [[], [flight({ time: '01:30', dueDate: '2026-12-15' })]]]) {
    synced(...list);
    atHome();
    on('2026-12-13', () => assert.ok(loadMissions()[0].upcoming));
    on('2026-12-14', () => {
      const [m] = loadMissions();
      assert.deepEqual([m.upcoming, m.time, m.chapter, m.dueDate, m.leave.departs], [undefined, '22:55', 'evening', '2026-12-14', '01:30 Tue 15 Dec']);
      assert.equal(countLeft([m]), 1);
    });
    on('2026-12-15', () => assert.equal(loadMissions().length, 0));
  }
});

test('trains and chores keep their own time, and have their own icon', () => {
  const train = { mode: 'train', departs: true, to: 'Malmö' };
  synced([flight({ travel: train }), flight({ id: 'book', travel: { mode: 'flight' } })], []);
  on('2026-12-14', () => {
    const [a, b] = loadMissions();
    assert.deepEqual([a.time, a.leave, iconOf(a)], ['14:30', undefined, 'train']);
    assert.deepEqual([b.time, b.leave, iconOf(b)], ['14:30', undefined, 'plane']);
  });
  assert.equal(iconOf({ category: 'travel' }), 'plane');
  assert.equal(iconOf({ category: 'home', travel: { mode: 'constructor' } }), 'house');
});

test('the strip shows the trip and its days', () => {
  const label = (from, to, day) => { synced([], [], HOME, [{ place: 'Lisbon', from, to }]); return on(day, () => { const t = currentTrip(); return t && [t.label, t.isNow]; }); };
  assert.deepEqual(label('2027-03-04', '2027-03-07', '2027-03-02'), ['Lisbon · 4–7 Mar', false]);
  assert.deepEqual(label('2027-03-04', '2027-03-07', '2027-03-07'), ['Lisbon · 4–7 Mar', true]);
  assert.equal(label('2027-03-04', '2027-03-07', '2027-03-08'), null);
  assert.deepEqual(label('2027-03-30', '2027-04-02', '2027-03-30'), ['Lisbon · 30 Mar – 2 Apr', true]);
  assert.deepEqual(label('2027-03-04', '2027-03-04', '2027-03-04'), ['Lisbon · 4 Mar', true]);
});

test('while I am away, what can wait in Copenhagen says so', () => {
  const trips = [{ place: 'Lisbon', from: '2026-12-13', to: '2026-12-16' }];
  const near = { lat: 55.68, lng: 12.57 };
  synced([
    mission('clean', { category: 'home', source: 'reminder', overdue: true, dueDate: '2026-12-10' }),
    mission('shop', { ...near, source: 'reminder', time: '17:00', dueDate: '2026-12-14' }),
    mission('late parcel', { ...near, category: 'parcel', source: 'email', dueDate: '2026-12-18' }),
    mission('parcel', { ...near, category: 'parcel', source: 'email', dueDate: '2026-12-15' }), // gone by then
    mission('dentist', { ...near, category: 'health', source: 'calendar', time: '10:00', dueDate: '2026-12-14' }),
    mission('bill', { category: 'bill', source: 'email', dueDate: '2026-12-18' }), // can be paid from anywhere
    mission('call', { source: 'reminder' }),
    mission('far', { lat: 55.4, lng: 10.4, source: 'reminder' }),
  ], [], HOME, trips);
  const waiting = (day) => on(day, () => loadMissions().filter((m) => canWait(m, currentTrip())).map((m) => m.title).sort());
  assert.deepEqual(waiting('2026-12-14'), ['clean', 'late parcel', 'shop']);
  assert.deepEqual(waiting('2026-12-12'), [], 'not before the trip');
  assert.deepEqual(waiting('2026-12-17'), []);
});

test('"Clock in" is at home, or at the office once I have been there', () => {
  const at = (time, work) => {
    mock.timers.enable({ apis: ['Date'], now: new Date(`2026-12-14T${time}:00`) });
    try { return work(); } finally { mock.timers.reset(); }
  };
  const OFFICE = 'Eksempelgade 2, 1000 København K'; // made up
  const shift = mission('work-2026-12-14', { title: 'Clock in', category: 'work', chapter: 'morning', time: '09:00', dueDate: '2026-12-14', shift: { from: '09:00', to: '17:00' }, bonus: 100 });
  synced([shift]);
  const load = () => loadMissions()[0];
  const near = { lat: 55.6801, lng: 12.5801 };
  at('10:00', () => {
    assert.ok(!noticeOffice(near), 'no office address yet');
    has(load(), { atHome: true, reward: 500 });
    assert.equal(whenWhere(load()), '09:00–17:00 · From home');
    saved.set('missions.office.v1', JSON.stringify({ address: OFFICE }));
    assert.ok(!noticeOffice(near), 'not found on the map yet');
    saved.set('missions.places.v1', JSON.stringify({ [OFFICE.toLowerCase()]: { lat: 55.68, lng: 12.58, area: 'Indre By' } }));
    assert.ok(!noticeOffice({ lat: 55.69, lng: 12.58 }), 'a kilometre away');
  });
  at('06:00', () => assert.ok(!noticeOffice(near), 'too early'));
  at('10:00', () => {
    assert.ok(noticeOffice(near));
    assert.ok(!noticeOffice(near), 'only news once');
    has(load(), { atHome: false, lat: 55.68, area: 'Indre By' });
    assert.equal(whenWhere(load()), '09:00–17:00 · Indre By');
    assert.ok(isLocked(load()));
  });
  at('16:59', () => assert.ok(isLocked(load())));
  at('17:00', () => {
    assert.ok(!isLocked(load()));
    complete(load());
    assert.ok(!isLocked(load()));
  });
});
function has(actual, expected) {
  for (const [k, v] of Object.entries(expected)) assert.deepEqual(actual[k], v, k);
}

test('the office says when the next shift is', () => {
  const next = (now, { shifts, trips = [], missions = [] } = {}) => {
    mock.timers.enable({ apis: ['Date'], now: new Date(`${now}:00`) });
    try {
      synced(missions, [], HOME, trips);
      if (shifts) saved.set('missions.cache.v1', JSON.stringify({ at: 0, missions, upcoming: [], trips, shifts: { from: '09:00', days: shifts } }));
      const list = loadMissions();
      const before = nextShift(list);
      if (!missions.length) return before;
      complete(list[0]);
      return [before, nextShift(list)];
    } finally { mock.timers.reset(); }
  };
  const shifts = ['2026-12-18', '2026-12-21', '2026-12-28'];
  assert.equal(next('2026-12-20T12:00', { shifts }), 'next shift Mon 9:00');
  assert.equal(next('2026-12-18T08:59', { shifts }), 'next shift today 9:00');
  assert.equal(next('2026-12-18T09:00', { shifts }), 'next shift Mon 9:00', 'working from home today');
  assert.equal(next('2026-12-21T18:00', { shifts }), 'next shift Mon 28 Dec, 9:00', 'a week away');
  assert.equal(next('2026-12-29T12:00', { shifts }), null, 'too long offline to know');
  // During a trip, not before it
  const trips = [{ place: 'Rome', from: '2026-12-21', to: '2026-12-22' }];
  assert.equal(next('2026-12-21T12:00', { shifts, trips }), 'after your trip');
  // An older script: weekdays, without the trip
  assert.equal(next('2026-12-18T12:00'), 'next shift Mon 9:00');
  assert.equal(next('2026-12-18T12:00', { trips }), 'next shift Wed 9:00');
  // Clocked out already
  const shift = mission('work-2026-12-18', { category: 'work', time: '09:00', dueDate: '2026-12-18', shift: { from: '09:00', to: '17:00' } });
  assert.deepEqual(next('2026-12-18T08:00', { shifts, missions: [shift] }), ['next shift today 9:00', 'next shift Mon 9:00']);
});
