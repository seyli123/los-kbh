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
  plans:     { label: 'Plans',       icon: 'glass',     color: '#ff5c9d', reward: 250 },
  // `stars` is how much it raises the wanted level when overdue. The others count for 1.
  debt:      { label: 'Debt',        icon: 'warning',   color: '#ff5c5c', reward: 500, stars: 2 },
  other:     { label: 'Side job',    icon: 'star',      color: '#b3a8c4', reward: 150 },
};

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

export const MAP = {
  // Where the map opens until the phone reports a position (Nørrebro).
  fallbackCenter: [12.5535, 55.6905],
  zoom: 13.4,
  colors: {
    land: '#0d0a14',
    building: '#15101f',
    water: '#1a2a46',
    park: '#17271f',
    road: '#2e2540',
    label: '#8d82a1',
    waypoint: '#b46bff',
  },
};

// The icons of the travel category. Without one of these, it's the plane.
export const RIDES = { flight: 'plane', train: 'train', bus: 'bus' };

export const FLIGHT = {
  airportMinutes: 120, // how long before departure I want to be there
  roundTo: 5,          // "Leave home by 11:50", not 11:53
  nearHomeKm: 60,      // an airport further from home isn't the one I leave home for
};

export const TRAVEL = {
  transitKmh: 25,     // to the airport or the station, with a suitcase: metro or train...
  transitWait: 10,    // ...plus minutes of walking and waiting
  detour: 1.3,        // streets are longer than a straight line
  bikeKmh: 15,
  walkKmh: 5,
  walkUnderKm: 0.5,   // closer than this: walk
  maxBikeMinutes: 90, // further than this: show the distance instead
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
