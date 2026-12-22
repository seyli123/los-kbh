import { addDays, dayOf, MEALS, startOf } from './character.js';
import { paydaysBetween, stepMission } from './heist.js';
import { plainPaydays } from './money.js';

// Made-up missions at real Copenhagen streets. No personal data.
// Dates are relative to today so the demo always looks fresh.

function day(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const SAMPLE_HOME = { lat: 55.68658, lng: 12.55742, area: 'Nørrebro' };

// { missions, upcoming, invites, trips }, like the Apps Script sends them
export function sampleMissions() {
  const today = day(0);
  const missions = [
    {
      id: 'kitchen', title: 'Clean the kitchen', category: 'home', chapter: 'heat',
      time: null, area: null, place: null, lat: null, lng: null,
      cost: 'Free', tip: 'Start with the sink. The rest follows.',
      reward: 300, overdue: true, dueDate: day(-7), source: 'reminder',
    },
    {
      id: 'laundry', title: 'Laundry run', category: 'laundry', chapter: 'heat',
      time: null, area: 'Nørrebro', place: 'Laundromat, Griffenfeldsgade 30', lat: 55.68763, lng: 12.55382,
      cost: '≈ 60 kr', tip: 'Bring detergent and a bag for the clean stuff.',
      reward: 250, overdue: true, dueDate: day(-9), source: 'reminder',
    },
    {
      id: 'internet', title: 'Pay the internet bill', category: 'bill', chapter: 'heat',
      time: null, area: null, place: null, lat: null, lng: null,
      cost: '650 kr', tip: 'Pay it from your banking app.',
      reward: 150, overdue: true, dueDate: day(-8), source: 'email',
    },
    {
      id: 'dentist', title: 'Dentist check-up', category: 'health', chapter: 'morning',
      time: '09:15', area: 'Østerbro', place: 'Dental clinic, Trianglen', lat: 55.69925, lng: 12.57705,
      cost: '≈ 450 kr', tip: 'Bring your health card.',
      reward: 500, overdue: false, dueDate: today, source: 'calendar',
    },
    {
      id: 'sync', title: 'Team sync', category: 'work', chapter: 'morning',
      time: '11:00', area: 'Kødbyen', place: 'The office, Høkerboderne 10', lat: 55.66837, lng: 12.55738,
      cost: 'Free', tip: 'Have one update ready and keep it short.',
      reward: 400, overdue: false, dueDate: today, source: 'calendar',
    },
    {
      id: 'shift', title: 'Clock in', category: 'work', chapter: 'morning',
      time: '09:00', area: null, place: null, lat: null, lng: null, shift: { from: '09:00', to: '17:00' },
      cost: 'Free', tip: 'Your salary is ready after 17:00.',
      reward: 500, overdue: false, dueDate: today, source: 'work',
    },
    {
      id: 'lunch', title: 'A proper lunch', category: 'meal', chapter: 'afternoon',
      time: '12:30', area: null, place: null, lat: null, lng: null,
      cost: null, tip: 'Sit down for it, without your phone.',
      reward: 50, overdue: false, dueDate: today, source: 'reminder',
    },
    {
      id: 'haircut', title: 'Haircut on Jægersborggade', category: 'barber', chapter: 'afternoon',
      time: '13:30', area: 'Nørrebro', place: 'Barber shop, Jægersborggade 20', lat: 55.69251, lng: 12.54443,
      cost: '≈ 350 kr', tip: 'Save a photo of the cut you want.',
      reward: 350, overdue: false, dueDate: today, source: 'email',
    },
    {
      id: 'parcel', title: 'Grab the parcel', category: 'parcel', chapter: 'afternoon',
      time: '15:00', area: 'Nørrebro', place: 'Parcel shop, Nørrebrogade 160', lat: 55.69575, lng: 12.54696,
      cost: 'Already paid', tip: 'Show the pickup code from the email.',
      reward: 250, overdue: false, dueDate: today, source: 'email',
    },
    {
      id: 'jacket', title: 'Pick up the winter jacket', category: 'clothes', chapter: 'afternoon',
      time: '16:15', area: 'Indre By', place: 'Clothes shop, Købmagergade 30', lat: 55.68028, lng: 12.57889,
      cost: '≈ 1.200 kr', tip: 'Try it on over a thick sweater.',
      reward: 300, overdue: false, dueDate: today, source: 'reminder',
    },
    {
      id: 'groceries', title: 'Stock up on groceries', category: 'groceries', chapter: 'evening',
      time: '17:30', area: 'Nørrebro', place: 'Supermarket, Nørrebrogade 52', lat: 55.6897, lng: 12.55624,
      cost: '≈ 250 kr', tip: 'Bring bags and the empty bottles for pant.',
      reward: 200, overdue: false, dueDate: today, source: 'reminder',
    },
    {
      id: 'gym', title: 'Leg day', category: 'gym', chapter: 'evening',
      time: '19:00', area: 'Vesterbro', place: 'Gym, Vesterbrogade 100', lat: 55.67205, lng: 12.54705,
      cost: 'Already paid', tip: 'Pack a towel and a padlock.',
      reward: 300, overdue: false, dueDate: today, source: 'calendar',
    },
    {
      id: 'electricity', title: 'Pay the electricity bill', category: 'bill', chapter: 'anytime',
      time: null, area: null, place: null, lat: null, lng: null,
      cost: '642 kr', tip: 'Pay it from your banking app.',
      reward: 150, overdue: false, dueDate: day(2), source: 'email',
    },
    {
      id: 'photos', title: 'Sort the holiday photos', category: 'other', chapter: 'cold',
      time: null, area: null, place: null, lat: null, lng: null,
      cost: 'Free', tip: 'Pick the best ten and delete the rest.',
      reward: 150, overdue: true, cold: true, dueDate: day(-23), source: 'reminder',
    },
  ];
  const upcoming = [
    {
      id: 'dinner', title: 'Dinner with Robin', category: 'plans', chapter: 'evening',
      time: '18:30', area: 'Christianshavn', place: 'Restaurant, Strandgade 50', lat: 55.67455, lng: 12.59465,
      cost: null, tip: 'Say yes, then show up on time.',
      reward: 250, overdue: false, dueDate: day(3), source: 'email',
    },
    {
      id: 'physio', title: 'Physio check', category: 'health', chapter: 'morning',
      time: '10:00', area: 'Frederiksberg', place: 'Clinic, Falkoner Allé 20', lat: 55.6815, lng: 12.5318,
      cost: '≈ 300 kr', tip: 'Wear something you can move in.',
      reward: 500, overdue: false, dueDate: day(7), source: 'calendar',
    },
    {
      id: 'drinks', title: 'Drinks with Kim', category: 'plans', chapter: 'evening',
      time: '20:00', area: null, place: null, lat: null, lng: null,
      cost: null, tip: 'Ask where you are meeting.',
      reward: 250, overdue: false, dueDate: day(5), source: 'email',
    },
  ];
  upcoming.push({
    id: 'pension', title: 'Meeting about the pension', category: 'appointment', chapter: 'morning',
    time: '10:30', area: 'Indre By', place: 'Pension fund, Bredgade 30', lat: 55.6842, lng: 12.5895,
    cost: null, tip: 'Write down your questions before you go.',
    reward: 300, overdue: false, dueDate: day(1), source: 'calendar',
  }, {
    id: 'present', title: 'Buy a birthday present', category: 'other', chapter: 'anytime',
    time: null, area: null, place: null, lat: null, lng: null,
    cost: null, tip: 'Ask for the receipt.',
    reward: 150, overdue: false, dueDate: day(2), source: 'reminder',
  }, {
    id: 'rent', title: 'Pay the rent', category: 'bill', chapter: 'anytime',
    time: null, area: null, place: null, lat: null, lng: null,
    cost: '7.500 kr', tip: 'Pay it from your banking app.',
    reward: 150, overdue: false, dueDate: day(6), activeFrom: day(3), source: 'reminder',
  });
  // A gym slot every morning. The app only shows the next one.
  for (const n of [1, 2, 3]) upcoming.push({
    id: `slot-${n}`, title: 'Morning swim', category: 'gym', chapter: 'morning', series: 'swim',
    time: '07:00', area: 'Islands Brygge', place: 'Harbour bath, Islands Brygge 14', lat: 55.66685, lng: 12.57835,
    cost: 'Free', tip: 'Pack a towel and a padlock.',
    reward: 300, overdue: false, dueDate: day(n), source: 'calendar',
  });
  upcoming.push({
    id: 'flight', title: 'Flight to Rome', category: 'travel', chapter: 'afternoon',
    time: '14:30', area: 'Kastrup', place: 'Copenhagen Airport, Lufthavnsboulevarden 6, 2770 Kastrup', lat: 55.62956, lng: 12.64942,
    travel: { mode: 'flight', departs: true, number: 'SK 1234', to: 'Rome' },
    cost: null, tip: 'Passport · check in online',
    reward: 400, overdue: false, dueDate: day(6), source: 'email',
  });
  const trips = [{ place: 'Rome', from: day(6), to: day(9) }];
  // Plans from messages, waiting for a yes or a no. Made up, like the rest. See invites.js.
  const received = `${today}T08:12:00.000Z`;
  const invites = [
    {
      id: 'offer-dinner', title: 'Dinner at Café Noir', from: 'Robin', app: 'WhatsApp', via: 'WhatsApp · Robin',
      date: today, time: '19:30', place: 'Café Noir, Elmegade 5', address: null, lat: 55.69087, lng: 12.55786, area: 'Nørrebro',
      cost: null, amount: null, tip: null, at: received, received: today, status: 'new', askAt: null,
    },
    {
      id: 'offer-concert', title: 'Concert at Musikbox', from: 'Kim', app: 'Instagram', via: 'Instagram · Kim',
      date: day(2), time: '20:00', place: 'Musikbox, Vesterbrogade 60', address: null, lat: 55.67322, lng: 12.55468, area: 'Vesterbro',
      cost: '250 kr', amount: 250, tip: null, at: received, received: today, status: 'new', askAt: null,
    },
    {
      id: 'offer-games', title: 'Board games at Alex’s', from: 'Alex', app: 'Messages', via: 'Messages · Alex',
      date: day(1), time: null, place: 'Alex’s place', address: null, lat: null, lng: null, area: null,
      cost: null, amount: null, tip: null, at: received, received: today, status: 'new', askAt: null,
    },
  ];
  // A new id each day, so tomorrow's demo starts unfinished.
  const fresh = (list) => list.map((m) => ({ ...m, id: `sample-${today}-${m.id}` }));
  // The wanted level when last week began and on Sunday at 20:00, like `weeks` from the Apps Script
  const weekday = (new Date().getDay() + 6) % 7;
  const weeks = { [day(-weekday - 7)]: { start: 3, end: 0, overdue: 0 } };
  // Today's boss, like `boss` from the Apps Script: the oldest overdue payment (pickBoss_), from 07:00
  const hour = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Copenhagen', hour: '2-digit', hourCycle: 'h23' });
  const internet = `sample-${today}-internet`;
  const boss = hour >= '07' ? { date: dayOf(new Date()), id: internet, ids: [internet], rule: 'overdue', days: 8, status: 'picked' } : null;
  // The hotel of the demo's heist is a mission already, because its day is close.
  const [heist] = sampleHeists();
  const hotel = heist.steps.find((step) => step.id === 'hotel');
  const step = {
    id: stepMission(heist, hotel), title: hotel.title, category: 'other', chapter: 'anytime', heist: heist.name, payment: true,
    time: null, area: null, place: null, lat: null, lng: null,
    cost: '≈ 3.200 kr', tip: 'Check that it can be cancelled.',
    reward: 150, overdue: false, dueDate: hotel.due, source: 'heist',
  };
  return { missions: [...fresh(missions), step], upcoming: fresh(upcoming), invites: fresh(invites), trips, weeks, boss };
}

// Four weeks of a made-up character, like `log` from the Apps Script: one week with three gym
// days, then three perfect ones.
export function sampleLog() {
  const days = {};
  const weekday = (new Date().getDay() + 6) % 7; // Monday is 0
  const first = -weekday - 28;
  for (let i = first; i < 0; i++) {
    const n = i - first;
    const inWeek = n % 7;
    // Three meals on five days of the week, and 23 missions, for the weekly recap
    const meals = [MEALS, MEALS, MEALS, ['lunch', 'dinner'], MEALS, ['breakfast', 'dinner'], MEALS][inWeek];
    const facts = {
      ...([0, 2, 4, ...(n >= 7 ? [5] : [])].includes(inWeek) && { gym: 1 }),
      ...(inWeek < 5 && { shift: 1 }),
      meal: meals.length, meals,
      missions: [4, 3, 5, 2, 4, 3, 2][inWeek],
      ...([1, 4].includes(inWeek) && { pay: 1 }),
      ...(n % 9 === 5 && { plans: 1 }),
      // The daily boss of the last week: beaten, beaten, beaten, none, missed, beaten
      ...(i >= -6 && i !== -4 && { boss: i === -5 ? 'missed' : 'beaten' }),
    };
    if (Object.keys(facts).length) days[day(i)] = facts;
  }
  return { since: day(first), date: day(0), days };
}

// A made-up heist, like `heists` from the Apps Script. The day is in its id, so tomorrow's demo starts again.
export function sampleHeists() {
  const today = dayOf(new Date());
  const heist = {
    id: `demo${today.replaceAll('-', '')}`, name: 'The Lisbon Job', target: 18000, deadline: addDays(today, 124), cut: 2200, autoCut: true,
    created: startOf(addDays(today, -80)), started: addDays(today, -80), autoSince: addDays(today, -80),
    steps: [
      { id: 'flights', title: 'Book the flights', estimate: 1450, done: true },
      { id: 'hotel', title: 'Book the hotel', due: addDays(today, 2), estimate: 3200 },
      { id: 'camera', title: 'Buy a camera bag', due: addDays(today, 60), estimate: 400, pocket: true },
      { id: 'plan', title: 'Plan the getaway route', due: addDays(today, 100) },
    ],
  };
  return [heist, {
    id: `next${today.replaceAll('-', '')}`, name: 'The New Bike', target: 9000, deadline: addDays(today, 300), cut: 0, autoCut: false, created: startOf(today), steps: [],
  }];
}

// A made-up month of cash, like `money` and `costs` from the Apps Script. Its ids have the day in them,
// like the missions.
export function sampleMoney() {
  const today = dayOf(new Date());
  const [last] = plainPaydays(today);
  // Before today, so what I try in the demo always comes after it
  const at = (hours) => new Date(Date.parse(startOf(today)) - hours * 3600000).toISOString();
  const entry = (id, kind, amount, name, when, more) => ({ id: `${kind === 'buy' ? 'buy' : 'money'}-sample-${today}-${id}`, kind, amount, name, at: when, ...more });
  const entries = [
    entry('start', 'salary', 9949 + 2200, null, startOf(last), { from: last }),
    entry('vault', 'vault', 12500, null, startOf(last)),
    entry('1', 'buy', 1249, 'Bike shop', at(76.4)),
    entry('2', 'buy', 312.5, 'Supermarket', at(54.1)),
    entry('3', 'buy', 45, 'Coffee bar', at(39.7)),
    entry('4', 'buy', 164, 'Bookshop', at(8.3)),
    entry('5', 'buy', 86, 'Bakery', at(5.6)),
    entry('6', 'buy', 79, 'FILMSTREAM.COM', at(30.2)),
    entry('7', 'buy', 93, 'Café de la Gare', at(2.4), { original: 12.5, currency: 'EUR', rate: 7.46 }),
    // That purchase paid a payment mission from an email, see clearByPurchase_ in Code.gs
    { id: `clear-sample-${today}-film`, kind: 'clear', amount: 79, name: 'Filmstream', mission: `mail-sample-${today}-film`, via: 'purchase', at: at(30.2) },
  ].filter((e) => e.kind !== 'buy' || e.at >= startOf(last));
  // The take: a cut on every payday so far, the flights, and something extra
  const [heist] = sampleHeists();
  for (const payday of paydaysBetween(heist.started, addDays(today, 1))) entries.push({ id: `cut-${heist.id}-${payday}`, kind: 'cut', amount: heist.cut, at: startOf(payday), heist: heist.id });
  entries.push(
    { id: `prep-${stepMission(heist, heist.steps[0])}`, kind: 'prep', amount: 1450, name: 'Book the flights', at: startOf(addDays(today, -40)), heist: heist.id, mission: stepMission(heist, heist.steps[0]) },
    entry('extra', 'extra', 350, 'Sold the old bike', startOf(addDays(last, -4)), { heist: heist.id }),
  );
  const costs = [
    { id: 'friend', name: 'Pay back Robin', amount: 500, day: null, since: last },
    { id: 'music', name: 'Music', amount: 99, day: 8, since: last },
    { id: 'phone', name: 'Phone', amount: 149, day: 28, since: last },
  ];
  for (const { id, name, amount, day: n } of costs.filter((cost) => cost.day)) {
    for (const month of new Set([last.slice(0, 7), today.slice(0, 7)])) {
      const due = `${month}-${String(n).padStart(2, '0')}`;
      if (due >= last && due <= today) entries.push({ id: `fix-${id}-${month}`, kind: 'fix', amount, name, at: startOf(due) });
    }
  }
  // Made up, like everything here. Spendable is Revolut and Danske together, so it's less.
  const revolut = [
    { currency: 'DKK', balance: 2841.5, at: at(5.6), kr: 2841.5 },
    { currency: 'EUR', balance: 64.2, at: at(2.4), kr: 479 },
  ];
  return { entries: entries.sort((a, b) => a.at.localeCompare(b.at)), costs, paydays: plainPaydays(today), revolut };
}
