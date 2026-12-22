// Everything you might want to tweak lives here.

// To add a category: pick an icon name from icons.js, a colour, and a default
// reward (used when a mission arrives without one).
// `local`: it can only be done in Copenhagen, so it can wait while I'm on a trip.
export const CATEGORIES = {
  barber:    { label: 'Barber',      icon: 'scissors',  color: '#ff5c9d', reward: 350, local: true },
  health:    { label: 'Dentist & doctor', icon: 'tooth',     color: '#ff5c9d', reward: 500, local: true },
  clothes:   { label: 'Clothes shop', icon: 'shirt',    color: '#ffd23d', reward: 300, local: true },
  groceries: { label: 'Supermarket', icon: 'cart',      color: '#ffd23d', reward: 200, local: true },
  parcel:    { label: 'Parcel pickup', icon: 'box',     color: '#ffd23d', reward: 250, local: true },
  work:      { label: 'Work',        icon: 'briefcase', color: '#ffae6b', reward: 400 },
  gym:       { label: 'Gym',         icon: 'dumbbell',  color: '#2de2c9', reward: 300, local: true },
  laundry:   { label: 'Laundry',     icon: 'washer',    color: '#7aa7ff', reward: 250, local: true },
  home:      { label: 'Safehouse',   icon: 'house',     color: '#7aa7ff', reward: 200, local: true },
  bill:      { label: 'Payment',     icon: 'banknote',  color: '#b46bff', reward: 150 },
  subscription: { label: 'Subscription', icon: 'repeat', color: '#b46bff', reward: 200 },
  bike:      { label: 'Bike',        icon: 'bike',      color: '#2de2c9', reward: 300, local: true },
  travel:    { label: 'Travel',      icon: 'plane',     color: '#8fd3ff', reward: 400 },
  // A meeting with the bank, the pension fund and so on. `work` is only my own job.
  appointment: { label: 'Appointment', icon: 'calendar', color: '#8fb8ff', reward: 300 },
  plans:     { label: 'Plans',       icon: 'glass',     color: '#ff5c9d', reward: 250 },
  meal:      { label: 'Meal',        icon: 'utensils',  color: '#c3e86b', reward: 50 },
  // `stars` is how much it raises the wanted level when overdue. Other payments count for 1, see WANTED.
  debt:      { label: 'Debt',        icon: 'warning',   color: '#ff5c5c', reward: 500, stars: 2 },
  other:     { label: 'Side job',    icon: 'star',      color: '#b3a8c4', reward: 150 },
};

// What is really done at home or on the phone, so without an address its place is "At home". Replies too, see missions.js.
export const DONE_AT_HOME = ['bill', 'debt', 'subscription', 'home', 'laundry'];

// The order is the order of the story. Overdue missions always go in `heat`, or in `cold` when
// they have been for weeks, and what's coming this week in `upcoming`.
export const CHAPTERS = [
  { id: 'heat',      label: 'The heat is on' },
  { id: 'morning',   label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening',   label: 'Evening' },
  { id: 'anytime',   label: 'Anytime' },
  { id: 'upcoming',  label: 'Upcoming' },
  { id: 'cold',      label: 'Cold cases' },
];

export const MAX_STARS = 5;
// The wanted level, see heatOf in missions.js. Code.gs has the same rules and numbers, and a test compares them.
export const WANTED = {
  overdueExtraDays: 7, // a payment or a debt this many days past its date: one star more
  ignoredDays: 8,      // a chore this many days past its date: one star
  never: ['plans', 'meal', 'gym'], // and "Clock in"
  lightsFrom: 3,       // stars: the police lights and the WANTED card
  mostRows: 6,         // missions on the WANTED card and on BUSTED
};

/* ---------- My character, see character.js ---------- */

// What counts for a stat when it's finished: these categories, "Clock in", and payments (`pay`, or
// `paylate` when it was overdue). Code.gs has the same list.
export const KINDS = ['gym', 'meal', 'work', 'shift', 'plans', 'pay', 'paylate'];

export const STATS = {
  fitness: { label: 'Fitness', icon: 'dumbbell',  color: '#2de2c9' },
  energy:  { label: 'Energy',  icon: 'bolt',      color: '#ffd23d' },
  sleep:   { label: 'Sleep',   icon: 'moon',      color: '#7aa7ff' },
  hustle:  { label: 'Hustle',  icon: 'briefcase', color: '#ffae6b' },
  respect: { label: 'Respect', icon: 'users',     color: '#b07cff' }, // the only place with its colour
};
// The stat that each kind raises
export const STAT_OF = { gym: 'fitness', meal: 'energy', work: 'hustle', shift: 'hustle', plans: 'respect', pay: 'respect', paylate: 'respect' };

export const CHARACTER = {
  start: 50,
  lowest: 5,       // no stat gets to zero
  gymGoal: 4,      // days a week, Monday to Sunday
  perGym: 1.5,     // up to the goal
  perMissedGym: 1, // on Sunday night, for each day under the goal
  tripPauses: 3,   // a week with this many days away has no goal
  // Energy is only about today: 50 at midnight, then 25 + 25 for each meal slot eaten. Before breakfastBy
  // without breakfast it's still 50, because there is time. A meal counts for the slot of the time it was
  // logged: breakfast before 11:00, lunch until 15:00, dinner until 22:00, and later not at all.
  energyStart: 50,
  perMeal: 25,
  breakfastBy: 11,
  lunchBy: 15,
  dinnerBy: 22,
  lowEnergy: 25,   // or less: the ring turns orange, like low cash
  perShift: 2,
  perWork: 1,      // other work missions, at most 2 a day
  perMissedShift: 1,
  workdays: 5,     // Monday to Friday
  perPlan: 6,
  perPay: 3,       // a payment mission finished on time
  perLatePay: 5,   // one that was overdue already
  perHit: 5,       // a day with a hit on a loan shark, however many
  perFree: 25,     // one that is at 0
  perBoss: 12,     // the daily boss, instead of what its mission gives (BOSS below)
  quietDays: 14,   // this long without friends is fine
  perQuietDay: 0.5,
};
// The body, from the first one to the last, and the Fitness at which each begins.
export const STAGES = [
  { id: 'skinny', label: 'Skinny', from: 0 },
  { id: 'lean',   label: 'Lean',   from: 20 },
  { id: 'normal', label: 'Normal', from: 40 },
  { id: 'fit',    label: 'Fit',    from: 60 },
  { id: 'buff',   label: 'Buff',   from: 80 },
];
// The skyline behind it, by the sun in Copenhagen, see sun.js
export const SKIES = [
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'day',     label: 'Day' },
  { id: 'sunset',  label: 'Sunset' },
  { id: 'night',   label: 'Night' },
];
// My name as lettering, instead of the text on the Character tab
export const NAME_IMAGE = { id: 'name', label: 'Name' };
export const STREAKS = [2, 4, 8]; // perfect weeks in a row, for a stronger glow each time
// Points for hours of sleep, with a straight line in between
export const SLEEP_SCORE = [[3, 20], [4.5, 35], [5.5, 50], [6.5, 72], [7, 100], [9, 100], [10, 85], [12, 60]];
export const SLEEP_OPTIONS = [[4.5, 'Under 5h'], [5.5, '5–6h'], [6.5, '6–7h'], [7.5, '7–8h'], [8.5, '8h+']];
export const ASK_SLEEP_FROM = 10; // o'clock, when neither the safehouse nor Apple Health has told by then

// The safehouse: going to sleep, the recorder of the night, and the morning. See safehouse.js and night.js.
// `defaults` are what Save game and the settings start with; what I pick is kept on the phone.
export const SAFEHOUSE = {
  eveningFrom: '20:00', // the card on the Character tab, until eveningTo the next morning
  eveningTo: '04:00',
  defaults: {
    bedtime: '23:40',
    wakeFrom: '05:00',  // the alarm rings at the first sound from here, or at wakeTo
    wakeTo: '05:15',
    sensitivity: 'medium', // low, medium or high: 18, 12 or 8 dB above the room (noise-gate.js)
    sound: 'off',       // a key of SLEEP_SOUNDS
    tone: 'rising',     // a key of WAKE_TONES
    before: 3,          // seconds of audio kept before each sound
    silence: 6,         // seconds of quiet that end a sound
    keepDays: 30,       // how long the tapes stay on the phone
    debug: false,       // the audio session, the AudioContext and the alarm's <audio> on the night screen
  },
  choices: { before: [2, 3, 5], silence: [6, 10, 20], keepDays: [7, 30, 90] },
  soundMinutes: 30,     // a sleep sound fades out after this
  soundVolume: 0.5,
  goalHours: 7,         // an objective of the morning
  quietSounds: 5,       // at most this many sounds is a quiet night
  minHours: 1,          // a shorter night doesn't count as one
  stirSeconds: 30,      // a sound this recent in the wake window rings the alarm
  medals: [
    { id: 'gold', from: 3, label: 'Gold', color: '#ffd23d' },
    { id: 'silver', from: 2, label: 'Silver', color: '#d9dde6' },
    { id: 'bronze', from: 1, label: 'Bronze', color: '#d08a4a' },
  ],
  none: { id: 'none', label: 'None', color: '#8f819e' },
};
// Made in code, see tones.js. The order is the order of ‹ ›.
export const SLEEP_SOUNDS = { off: 'Off', brown: 'Brown noise', pink: 'Pink noise', white: 'White noise', rain: 'Rain', ocean: 'Ocean', fan: 'Fan' };
export const WAKE_TONES = { rising: 'Rising', beep: 'Classic beep', ring: 'Phone ring', synthwave: 'Synthwave' };
export const SENSITIVITY = { low: 'Low', medium: 'Medium', high: 'High' };
export const QUICK = { meal: 20, gym: 300 }; // the game's reward of the quick buttons. Not shown any more
export const OFFICE = { nearKm: 0.3, from: '07:00', to: '18:00' }; // seen here then: an office day

/* ---------- My real money, see money.js ---------- */

export const CASH = {
  payday: 25,       // like PAYDAY in Code.gs
  low: 7500,        // kr, or less: the number turns orange
  earlyDays: 5,     // the salary can be entered this long before payday
  shownPurchases: 8,
};

// Heists: big savings goals, see heist.js. MAX_HEISTS and MAX_STEPS in Code.gs are the same.
export const HEIST = {
  most: 6,          // that aren't over
  steps: 12,        // prep steps in one
  fundDays: 20,     // a payday can be funded this long after it
  mostLabels: 8,    // months under the bar
};

// Loan sharks, see shark.js. Code.gs has the same numbers as HIT_DAYS and REOPEN_DAYS, and a test compares them.
export const SHARK = {
  most: 4,          // that aren't at 0
  blocks: 20,       // of his health
  hitDays: 3,       // this long after I said yes on payday, the hit has to be made
  askDays: 5,       // "Hit him with 800 kr?" comes on payday, or this many days after it
  reopenDays: 30,   // an undone last hit brings him back this long after he was at 0
  shownHits: 36,    // of the plan
};

// The weekly recap, "Mission passed": the week is Monday to Sunday, and it's over on Sunday at `endsAt` in
// Copenhagen. The targets of the six objectives; the gym's is CHARACTER.gymGoal. See recap.js.
export const RECAP = {
  endsAt: '20:00',
  missions: 20,  // finished, from anywhere
  mealDays: 5,   // days with breakfast, lunch and dinner
  plans: 2,      // plans finished, also invites I was in on
  keep: 26,      // recaps kept on the phone
  medals: [
    { id: 'gold', missed: 0, label: 'Gold medal', color: '#ffd23d' }, // of the objectives that count, see recap.js
    { id: 'silver', missed: 1, label: 'Silver medal', color: '#d9dde6' },
    { id: 'bronze', missed: 2, label: 'Bronze medal', color: '#d08a4a' },
  ],
  none: { id: 'none', label: 'Tough week', color: '#5d5568' },
};

// Invites: plans from messages, as job offers that I accept or decline, see invites.js and offers.js.
export const INVITES = {
  clashMinutes: 120,    // a plan this close to something else with a time clashes with it
  workTo: '17:00',      // when a working day ends, if an older script doesn't say
  maybeAgain: 10,       // o'clock the next day, like MAYBE_AGAIN in Code.gs
  keepDays: 7,          // an invite without a day expires this long after it came, like FADE_DAYS
  undoSeconds: 5,
};
// The tag on the card and "Reply in …". Without a link, there is no reply line. Lowercase names.
export const MESSAGE_APPS = {
  whatsapp:  { label: 'WhatsApp',  color: '#25d366', link: 'whatsapp://' },
  messages:  { label: 'Messages',  color: '#34c759', link: 'sms:' },
  imessage:  { label: 'Messages',  color: '#34c759', link: 'sms:' },
  instagram: { label: 'Instagram', color: '#ff4f9a', link: 'instagram://' },
  messenger: { label: 'Messenger', color: '#3d8bff', link: 'fb-messenger://' },
  telegram:  { label: 'Telegram',  color: '#2aabee', link: 'tg://' },
  signal:    { label: 'Signal',    color: '#5b8cff', link: 'sgnl://' },
};

// Finishing a mission by being there, see arrival.js
export const ARRIVAL = {
  nearM: 100,
  undoSeconds: 10,
  chipM: 300,       // the GPS chip on the map shows from here
};

// The card of the next mission, see next.js
export const NEXT = {
  leaveMinutes: 30, // this long before I have to leave, it grows
  doneMinutes: 30,  // until this long before it starts, Done is a quiet button on its card
};

export const MAP = {
  // Where the map opens until the phone reports a position (Nørrebro).
  fallbackCenter: [12.5535, 55.6905],
  fallbackZoom: 13.4,
  wide: { lat: 48, lng: 9, zoom: 4 }, // on a trip to a city that isn't known yet: Europe, and not home
  countryZoom: 5.5, // on a trip to a country
  zoom: 15,         // my neighbourhood, with the names of the streets
  meZoom: 17,       // the second tap on MAP
  togetherKm: 15,   // the next mission is on the first view with me, up to this far
  colors: {
    land: '#0d0a14',
    building: '#15101f',
    water: '#1a2a46',
    park: '#17271f',
    road: '#2e2540',
    label: '#8d82a1',
    street: '#d3c8e6',
    route: '#ff3d9a',
    routeEdge: '#000000',
    waypoint: '#b46bff',
    reach: '#8af58f',
  },
};

// The icons of the travel category. Without one of these, it's the plane.
export const RIDES = { flight: 'plane', train: 'train', bus: 'bus' };

export const FLIGHT = {
  airportMinutes: 120, // how long before departure I want to be there
  roundTo: 5,          // "Leave home by 11:50", not 11:53
  nearHomeKm: 60,      // an airport further from home isn't the one I leave home for
};

// How long a way takes, without a route. The speeds are in ROUTES.modes.
export const TRAVEL = {
  detour: 1.3,        // streets are longer than a straight line
  hereKm: 0.05,       // closer than this: I'm there
  walkUnderKm: 0.5,   // closer than this I walk, also with a bike or a car
  walkTripKm: 2,      // on a trip, until I say how I get around: walk under this, and a car above it
  tripKm: 100,        // further than this from the trip's city, a place isn't part of the trip
};

// Postcodes to the area names in the app. Elsewhere, the town's name is used.
export const AREAS = [
  [1000, 1399, 'Indre By'], [1400, 1449, 'Christianshavn'], [1450, 1499, 'Indre By'],
  [1500, 1799, 'Vesterbro'], [1800, 2000, 'Frederiksberg'], [2100, 2100, 'Østerbro'],
  [2150, 2150, 'Nordhavn'], [2200, 2200, 'Nørrebro'], [2300, 2300, 'Amager'],
  [2400, 2400, 'Nordvest'], [2450, 2450, 'Sydhavnen'], [2500, 2500, 'Valby'],
  [2700, 2700, 'Brønshøj'], [2720, 2720, 'Vanløse'],
];

// Looking up addresses for the map, see places.js.
export const LOOKUP = {
  center: { lat: 55.68, lng: 12.57 },
  box: { south: 55.5, west: 12.2, north: 55.85, east: 12.75 }, // greater Copenhagen
  gapMs: 1100,          // both services are free: at most 1 request a second
  timeoutMs: 10000,
  retryMissAfterDays: 14,
  keep: 400,            // addresses to remember
};

// The same on a trip, see abroad.js
export const ABROAD = {
  aroundKm: 40,         // another town than the trip's city, only when the address names it
  sameSpotKm: 1,        // answers further apart than this aren't one place, and then nobody knows which one is meant
};

// The search on the map (search.js), with Photon: worldwide, the nearest first.
export const SEARCH = {
  letters: 3,           // from this many
  waitMs: 300,          // after the last key
  timeoutMs: 8000,
  results: 6,
  recent: 5,            // places I chose, on this phone only
  positionDecimals: 2,  // about a kilometre: enough to put the nearest first
};

// How I get around (ways.js) and the routes (routes.js). `profile` is openrouteservice's name for it: without one there are no routes, only
// the estimate (`isGuess`). `by` is how the app says it, `brief` on the small card. The estimate: `kmh`, from `nearKm` on `farKmh`, plus `wait` minutes, and null after
// `maxMinutes`. `extra` minutes come off when I have to leave.
export const ROUTES = {
  modes: {
    bike: { label: 'Bike', icon: 'bike', profile: 'cycling-regular', by: 'by bike', kmh: 15, maxMinutes: 90 },
    walk: { label: 'Walk', icon: 'walk', profile: 'foot-walking', by: 'on foot', kmh: 5, maxMinutes: 90 },
    car: { label: 'Car', icon: 'car', profile: 'driving-car', by: 'by car', note: 'without traffic', kmh: 30, nearKm: 10, farKmh: 70, maxMinutes: 240, extra: 5, why: 'to park' },
    transit: { label: 'Metro and bus', icon: 'train', by: 'by metro and bus', brief: 'by metro', isGuess: true, kmh: 25, wait: 10, maxMinutes: 90, extra: 10, why: 'to be sure' },
  },
  reuseMinutes: 5,  // the same route again within this time, if I'm still...
  reuseMeters: 60,  // ...this close to where it began
  showMeters: 150,  // one I have already is drawn for a mission I have to leave for, this close to where it began
  timeoutMs: 15000,
};

// The GPS (gps.js)
export const GPS = {
  accuracyM: 35,       // a position that is less exact doesn't count
  offRouteM: 40,       // further from the line than this...
  offRouteFixes: 3,    // ...so many times in a row: a new route
  newRouteMs: 15000,   // at most once in this time
  thereM: 40,          // "You're there", for a place that isn't a mission. Missions have ARRIVAL.nearM
  stopM: 400,          // a mission this close to the rest of the route can be a stop
  mostStops: 3,        // to offer on one trip, because each costs a request
  zoom: { bike: 17, walk: 17.4, car: 16.2 },
  keepMinutes: 60,     // after iOS closed the app, I can go on within this time
  demoSpeed: 3,        // the demo rides by itself, this much faster than I would
};

// The daily boss (boss.js): Code.gs picks it at `from` (BOSS_FROM), and it can be beaten until `until` (BOSS_UNTIL).
// A test compares them. Beating it gives CHARACTER.perBoss Respect and takes `pardon` wanted stars off for that day.
export const BOSS = { from: '07:00', until: '22:00', pardon: 1 };
