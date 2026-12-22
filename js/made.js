// Missions I made of a place on the map. The script keeps them, so every browser has them (saveMade_ in Code.gs). Until it
// has answered, and in the demo, they come from here.
import { addDays, dayOf } from './character.js';
import { CATEGORIES } from './config.js';
import { getMade, setMade } from './sync.js';

const COLD_DAYS = 14;  // like COLD_DAYS in Code.gs
const AHEAD = 7;       // upcoming in the 7 days before, like UPCOMING_DAYS
const MOST_DAYS = 365;
const BY_PLACE = ['barber', 'health', 'clothes', 'groceries', 'parcel', 'gym', 'laundry', 'bike']; // MADE_CATEGORIES in Code.gs

const newId = () => `made-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join('')}`;
// The category with the same icon as the place on the map
const categoryOf = (place) => BY_PLACE.find((name) => CATEGORIES[name].icon === place.icon) || null;

// What's wrong with the form, or null
export function problemWith({ title, date }, today) {
  if (!title.trim()) return 'Give it a title.';
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return 'Pick a day.';
  if (date < today) return 'That day is over. Pick today or later.';
  return date > addDays(today, MOST_DAYS) ? 'That is more than a year away.' : null;
}

// Returns its id. Then sync().
export function make(place, { title, date, time }) {
  const id = newId();
  setMade({ ...getMade(), [id]: {
    title: title.trim().replace(/\s+/g, ' ').slice(0, 70), date, ...(time && { time }),
    name: place.name, address: place.area || '', area: '', lat: place.lat, lng: place.lng, ...(categoryOf(place) && { category: categoryOf(place) }),
  } });
  return id;
}

// The ones the script doesn't have yet, like in its answer. `known` is what it sent.
export function madeHere(known, now = new Date()) {
  const today = dayOf(now);
  const sent = new Set(known.flatMap((m) => [m.id, ...(m.aliases || [])]));
  const all = Object.entries(getMade()).filter(([id, m]) => !sent.has(id) && m.date <= addDays(today, AHEAD)).map(([id, m]) => missionOf(id, m, today));
  return { missions: all.filter((m) => m.dueDate <= today), upcoming: all.filter((m) => m.dueDate > today) };
}

export function missionOf(id, { title, date, time = null, name, address, lat, lng, category }, today) {
  const overdue = date < today;
  const cold = date < addDays(today, -COLD_DAYS);
  return {
    id, aliases: [], title, category: category || 'other',
    chapter: cold ? 'cold' : overdue ? 'heat' : !time ? 'anytime' : time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening',
    time, place: [name, address].filter(Boolean).join(', '), address: null, lat, lng, area: null, travel: null, cost: null, tip: null, reward: null, bonus: 0,
    overdue, cold, dueDate: date, activeFrom: date, payment: false, amount: null, since: today, series: null, source: 'made', via: null, heist: null,
  };
}
