// Where missions come from, and everything we work out about them.
import { addDays, dayOf } from './character.js';
import { CATEGORIES, CHAPTERS, DONE_AT_HOME, FLIGHT, LOOKUP, MAP, MAX_STARS, OFFICE, RIDES, ROUTES, TRAVEL, WANTED } from './config.js';
import { distanceKm, travelMinutes } from './geo.js';
import { acceptedHere } from './invites.js';
import { madeHere } from './made.js';
import { areaOf, chosenPlace, findPlace, isMissing, partsOf, placeKey, tidyAddress } from './places.js';
import { read, write } from './storage.js';
import { doneAt, isDone, isDropped, isPayment } from './store.js';
import { SAMPLE_HOME, sampleLog, sampleMissions } from './sample-data.js';
import { getCached, getHome, getMine, isLive } from './sync.js';
import { wayForMission } from './ways.js';

// What we have right now: the last sync, or the demo. sync() in sync.js fetches new ones.
export function loadMissions() {
  const sent = (isLive() ? getCached() : sampleMissions()) || {};
  // An invite I said I'm in on here is a plan at once, also before the script knows.
  const accepted = acceptedHere();
  // The same for one I made of a place on the map.
  const made = madeHere([...(sent.missions || []), ...(sent.upcoming || [])]);
  const missions = [...(sent.missions || []), ...accepted.missions, ...made.missions];
  const upcoming = [...(sent.upcoming || []), ...accepted.upcoming, ...made.upcoming];
  return onlyNext([
    // When I have to leave home can be on another day than the flight.
    ...missions.map((m) => (m.travel?.departs && !m.overdue ? comingUp(m) : normalise(m))).filter(Boolean),
    ...upcoming.map(comingUp).filter(Boolean),
  ].filter(isCurrent));
}

// Of what repeats, like a daily gym slot, only the next one is upcoming.
function onlyNext(missions) {
  const next = new Map();
  for (const m of missions) {
    if (m.upcoming && m.series && !(sortKey(next.get(m.series) || m) < sortKey(m))) next.set(m.series, m);
  }
  return missions.filter((m) => !m.upcoming || !m.series || next.get(m.series) === m);
}

// Everything with a date in the next 7 days. Whether one is still to come depends on today's
// date and not on the last sync, so it also turns into a normal mission without internet.
function comingUp(m) {
  const mission = normalise(m);
  if (!mission.dueDate) return mission;
  // Chores stay when their day is over, also before the next sync. Appointments don't.
  const isChore = (['reminder', 'made'].includes(m.source) && m.category !== 'meal') || ['bill', 'debt'].includes(m.category);
  if (daysFromToday(mission.dueDate) < 0 && !isChore) return null;
  // Bills and the like can be paid a few days early. A flight has its own day, see leaveBy.
  const isEarly = daysFromToday((!mission.leave && m.activeFrom) || mission.dueDate) > 0;
  if (!isEarly) return mission;
  return isDone(mission.id) ? null : { ...mission, upcoming: true, chapter: 'upcoming' };
}

// The safehouse: { lat, lng, area }, or null if I didn't fill in my address or nobody knows it.
export const homeLookup = () => (isLive() && getHome() ? tidyAddress(getHome()) : null);
export const homeSpot = () => (isLive() ? homeLookup() && findPlace(homeLookup()) : SAMPLE_HOME);

/* ---------- Work ---------- */

const AT_OFFICE_KEY = 'missions.atOffice.v1'; // the last day I was seen there
export const officeLookup = () => (isLive() && getMine('office') ? tidyAddress(getMine('office')) : null);
export const officeSpot = () => officeLookup() && findPlace(officeLookup());

// Being near the office once is enough for the whole day, because the app can't look while it's
// closed. Returns true when that is news.
export function noticeOffice(me, now = new Date()) {
  const office = officeSpot();
  if (!office || read(AT_OFFICE_KEY) === dayOf(now)) return false;
  const time = clock(now);
  if (time < OFFICE.from || time >= OFFICE.to || distanceKm(me, office) > OFFICE.nearKm) return false;
  write(AT_OFFICE_KEY, dayOf(now));
  return true;
}
const clock = (date) => date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

// "Clock in" is at the office when I've been there today, and otherwise at home.
function workplace(m) {
  if (!m.shift) return {};
  const office = read(AT_OFFICE_KEY) === m.dueDate && officeSpot();
  return office
    ? { lat: office.lat, lng: office.lng, area: office.area, address: officeLookup(), place: `The office, ${officeLookup()}` }
    : { place: 'From home' };
}

// Work without a place of its own, or in "Room 4", is at the office, if that is on the map.
function isAtOffice(m, spot) {
  const office = officeSpot();
  if (!office || hasLocation(m)) return false;
  return !m.address || (!m.lookup.includes('\n') && isMissing(m.lookup)) || (hasLocation(spot) && distanceKm(spot, office) < 0.05);
}

// It only pays when the working day is over.
export const isLocked = (m, now = new Date()) => Boolean(m?.shift) && !isDone(m.id) && clock(now) < m.shift.to;

// For the office on the map: "next shift Mon 9:00", "after your trip", or null.
export function nextShift(missions, now = new Date()) {
  if (currentTrip()?.isNow) return 'after your trip';
  const today = dayOf(now);
  const { from, days } = getCached()?.shifts || plainShifts(today);
  // Today's has begun, or I have already clocked out.
  const isOver = clock(now) >= from || missions.some((m) => m.shift && isDone(m.id));
  const day = days.find((d) => d > today || (d === today && !isOver));
  if (!day) return null;
  const isFar = day >= addDays(today, 7); // then the weekday alone could be the wrong week
  const when = day === today ? 'today' : isFar ? `${shortDate(day)},` : shortDate(day).split(' ')[0];
  return `next shift ${when} ${from.replace(/^0/, '')}`;
}
// An older script doesn't send the working days. It knows the holidays, and this doesn't.
function plainShifts(today) {
  const { trips = [] } = getCached() || {};
  const isFree = (day) => [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()) || trips.some((t) => t.from <= day && t.to >= day);
  return { from: '09:00', days: Array.from({ length: 21 }, (_, i) => addDays(today, i)).filter((day) => !isFree(day)) };
}

// What the script knows about my character's days, see character.js.
export const loadLog = () => (isLive() ? getCached()?.log : sampleLog());
// Today's boss from the script, see boss.js
export const loadBoss = () => (isLive() ? getCached()?.boss : sampleMissions().boss) || null;

export const isDueToday = (m) => Boolean(m.dueDate) && daysFromToday(m.dueDate) === 0;

// Finished missions stay for the rest of the day. Yesterday's appointments can
// still be in the last sync when the phone is offline.
function isCurrent(m) {
  if (isDropped(m.id)) return false;
  const finished = doneAt(m.id);
  if (finished) return finished.toDateString() === new Date().toDateString();
  return m.overdue || !m.time || !m.dueDate || daysFromToday(m.dueDate) >= 0;
}

// What to look its place up with, see placeKey in places.js: on a day I'm on a trip, around that city. Flights, trains and hotels
// have their own rules, so they are looked up like at home.
export const lookupOf = (m, day = m.dueDate) => placeKey(m.address, !m.address || m.category === 'travel' || m.travel ? null : tripOn(day)?.place);

// My real missions come with an address. The demo already has coordinates.
function located(m) {
  if (!m.address || hasLocation(m)) return {};
  const spot = findPlace(m.lookup);
  // A postcode abroad can be one of Copenhagen's too.
  const area = m.area || (!m.lookup.includes('\n') && areaOf(partsOf(m.address).postcode)) || spot?.area || null;
  return { lat: spot?.lat ?? null, lng: spot?.lng ?? null, area };
}

// A payment, a chore in the house, or "Reply to Robin". A heist's step is a payment too, but it can be in any shop.
const REPLY = /^(?:reply|respond|rsvp|svar)(?!\p{L})/iu;
const isDoneAtHome = (m, category) => DONE_AT_HOME.includes(category) || (isPayment(m) && !m.heist) || REPLY.test(m.title || '');

// The place I picked for it with "Find the place"
function chosen(m) {
  const spot = chosenPlace([m.id, ...(m.aliases || [])]);
  return spot && { lat: spot.lat, lng: spot.lng, place: m.place || spot.name, isChosen: true };
}

function normalise(original) {
  const m = { ...original, ...workplace(original), ...chosen(original) };
  m.lookup = lookupOf(m);
  // The same errand can come back under another id, e.g. first from an email and
  // then from the calendar. Use the id it was finished under.
  const ids = [m.id, ...(m.aliases || [])];
  const id = ids.find(isDone) ?? m.id;
  const category = Object.hasOwn(CATEGORIES, m.category) ? m.category : 'other';
  const cold = Boolean(m.overdue && m.cold);
  const isLater = Boolean(m.dueDate) && daysFromToday(m.dueDate) > 0; // a bill that is due in 2 days, at 10:00
  const chapter = cold ? 'cold' : m.overdue ? 'heat' : isLater ? 'anytime'
    : CHAPTERS.some((c) => c.id === m.chapter && !['heat', 'upcoming', 'cold'].includes(c.id)) ? m.chapter
    : 'anytime';
  const reward = Number.isFinite(m.reward) ? m.reward : CATEGORIES[category].reward + (Number(m.bonus) || 0);
  // Without an address, it's in the safehouse on the map. One that nobody can find isn't, though.
  const spot = located(m);
  const atOffice = category === 'work' && !m.shift && isAtOffice(m, spot);
  const atHome = !atOffice && !m.address && !hasLocation(m) && !m.travel?.departs;
  // That doesn't say where it happens: only some of it is really at home, and a match or a holiday has no place at all.
  const anywhere = atHome && (m.place === 'Online' || isDoneAtHome(m, category)); // at home, on the phone or online
  const noPlace = atOffice ? 'At the office' : !atHome ? null : ['plans', 'appointment'].includes(category) ? 'No place yet'
    : anywhere ? 'At home' : null;
  const mission = { ...m, ...spot, ...(atOffice && { lat: null, lng: null }), atHome, anywhere, atOffice, place: m.place || noPlace, id, ids, category, chapter, cold, reward };
  return { ...mission, ...leaveBy(mission) };
}

// A flight's time is when I have to leave home, which can be the day before. The script doesn't
// know how far that is, only this phone does. When it doesn't leave from near home, or I haven't
// filled in my address, it's when to be at the airport.
function leaveBy(m) {
  if (m.travel?.mode !== 'flight' || !m.travel.departs || !m.time || !m.dueDate) return {};
  const home = hasLocation(m) && homeSpot();
  const fromHome = Boolean(home) && distanceKm(home, m) < FLIGHT.nearHomeKm;
  const [hours, minutes] = m.time.split(':').map(Number);
  const early = FLIGHT.airportMinutes + (fromHome ? toAirport(home, m) : 0);
  const total = Math.floor((hours * 60 + minutes - early) / FLIGHT.roundTo) * FLIGHT.roundTo;
  const days = Math.floor(total / 1440);
  const pad = (n) => String(n).padStart(2, '0');
  const rest = total - days * 1440;
  const time = `${pad(Math.floor(rest / 60))}:${pad(rest % 60)}`;
  const day = parseDay(m.dueDate);
  day.setDate(day.getDate() + days);
  const dueDate = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
  const chapter = ['heat', 'cold'].includes(m.chapter) ? m.chapter : rest < 720 ? 'morning' : rest < 1020 ? 'afternoon' : 'evening';
  return { time, chapter, ...(!m.overdue && { dueDate }), leave: { fromHome, departs: `${m.time}${days ? ` ${shortDate(m.dueDate)}` : ''}` } };
}

// By metro or train, or the way I chose for this flight. The 2 hours at the airport are room enough for the metro, but not for parking.
function toAirport(home, m) {
  const mode = wayForMission(m.ids);
  const minutes = mode && travelMinutes(home, m, mode);
  return minutes ? minutes + (mode === 'car' ? ROUTES.modes.car.extra : 0) : travelMinutes(home, m, 'transit') || 0;
}

// "Leave home by 11:50", or "At the airport by 12:30"
export const leaveText = (m) => (m.leave ? `${m.leave.fromHome ? 'Leave home' : 'At the airport'} by ${m.time}` : null);

export const iconOf = (m) => (m.shark ? 'fin' : Object.hasOwn(RIDES, m.travel?.mode ?? '') ? RIDES[m.travel.mode] : CATEGORIES[m.category].icon);

/* ---------- Trips ---------- */

const allTrips = () => (isLive() ? getCached() : sampleMissions())?.trips || [];
// The trip of a day, or null. The day I go from one to the next has two: the one that begins.
export function tripOn(day) {
  return (day && allTrips().filter((t) => t.from <= day && t.to >= day).sort((a, b) => b.from.localeCompare(a.from))[0]) || null;
}

// The trip a place is on, or null: on that day (or today, for what is older), and not a place at home on the day I leave.
export function tripAt(spot, day) {
  const today = dayOf(new Date());
  const trip = tripOn(day > today ? day : today);
  const city = trip && spot && findPlace(`\n${trip.place}`);
  if (!city) return trip;
  const [south, north, west, east] = city.box;
  const isInside = spot.lat >= south && spot.lat <= north && spot.lng >= west && spot.lng <= east;
  return isInside || distanceKm(city, spot) < TRAVEL.tripKm ? trip : null;
}

// What to look up for the trip I'm on and the ones to come, see lookUp in places.js: only the city, so the map can open there
export const tripCities = (today = dayOf(new Date())) => (isLive() ? allTrips().filter((t) => t.to >= today).map((t) => `\n${t.place}`) : []);

// Where the map opens before the iPhone says where I am: { lat, lng, zoom }, or null for Copenhagen. `last` is where I was. On a trip
// that only counts when it was there: the map never opens at home then.
export function opensAt(last, today = dayOf(new Date())) {
  const trip = tripOn(today);
  if (!trip) return last;
  const city = findPlace(`\n${trip.place}`);
  if (!city) return MAP.wide;
  const [south, north, west, east] = city.box;
  const home = homeSpot();
  const isThere = last && last.lat >= south && last.lat <= north && last.lng >= west && last.lng <= east && !(home && distanceKm(home, last) < 1);
  return isThere ? last : { lat: city.lat, lng: city.lng, zoom: city.isArea ? MAP.countryZoom : MAP.fallbackZoom };
}

// "In Lisbon", all day: { place, label, isNow }, for the strip at the top. The first one that
// isn't over.
export function currentTrip() {
  const trip = allTrips().find((t) => daysFromToday(t.to) >= 0);
  return trip ? { ...trip, label: `${trip.place} · ${dayRange(trip.from, trip.to)}`, isNow: daysFromToday(trip.from) <= 0 } : null;
}

// The line under it: "Tue 22 Dec · Trip to the 28th", or how many missions are left
export function mapLine(trip, left, now = new Date()) {
  const date = now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  if (!trip?.isNow) return `${date} · ${left} ${left === 1 ? 'mission' : 'missions'} left`;
  const days = daysFromToday(trip.to);
  const n = parseDay(trip.to).getDate();
  const end = [11, 12, 13].includes(n) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  return `${date} · ${days <= 0 ? 'Trip ends today' : days > 27 ? `Trip to ${dayRange(trip.to, trip.to)}` : `Trip to the ${n}${end}`}`;
}

// The title of the map, by the spot it opened on: null for Copenhagen, which has its image, and else the city of the
// trip I'm on, or "Out of town". Without a spot, the map opens on Copenhagen.
export function mapTitle(spot, trip) {
  const { south, north, west, east } = LOOKUP.box;
  if (!spot || (spot.lat >= south && spot.lat <= north && spot.lng >= west && spot.lng <= east)) return null;
  return trip?.isNow ? trip.place : 'Out of town';
}

// "18–22 Dec", "30 Dec – 2 Jan", "18 Dec"
function dayRange(from, to) {
  const text = (iso) => parseDay(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (from === to) return text(from);
  return from.slice(0, 7) === to.slice(0, 7) ? `${parseDay(from).getDate()}–${text(to)}` : `${text(from)} – ${text(to)}`;
}

// Whether a mission in Copenhagen can wait until I'm back: no appointment, and no last day
// before then. A reminder is only my own plan, so its date doesn't matter.
export function canWait(m, trip) {
  if (!trip?.isNow || m.upcoming || isDone(m.id) || ['travel', 'plans', 'work'].includes(m.category)) return false;
  const isThere = hasLocation(m) ? distanceKm(LOOKUP.center, m) < FLIGHT.nearHomeKm : CATEGORIES[m.category].local;
  if (!isThere) return false;
  return m.source === 'reminder' || (!m.time && (!m.dueDate || parseDay(m.dueDate) > parseDay(trip.to)));
}

export const hasLocation = (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng);
export const countLeft = (missions) => missions.filter((m) => !m.upcoming && !isDone(m.id)).length;

// Whether it's shown in red: overdue, and not a cold case, unless that is a debt. That isn't the same as
// giving a star: an overdue chore only does after a while, see heatOf.
export const isLate = (m) => Boolean(m.overdue) && (!m.cold || m.category === 'debt');

export const isMoney = (m) => isPayment(m) || ['bill', 'debt', 'subscription'].includes(m.category);
// The amount, for a payment: "642 kr"
export const moneyOf = (m) => (isMoney(m) && /\d/.test(m.cost || '') ? m.cost : null);

/* ---------- The wanted level ---------- */

// What a mission does to the wanted level: { stars, why, days, nextIn }. Same rules as stars_ in Code.gs.
//   why     'debt' or 'overdue' for money past its date, 'ignored' for a chore, or null when it never counts
//   days    past its date
//   nextIn  the days until its next star, or null when there is none to come
const NOTHING = { stars: 0, why: null, days: 0, nextIn: null };
export function heatOf(m) {
  if (WANTED.never.includes(m.category) || m.shift || (m.cold && m.category !== 'debt')) return NOTHING;
  const daysSince = (day) => (day ? Math.max(0, -daysFromToday(day)) : 0);
  // What I said yes to on payday, for a loan shark: one star, however late
  if (m.shark?.kind === 'hit') return { stars: m.overdue ? 1 : 0, why: 'shark', days: daysSince(m.dueDate), nextIn: m.overdue || !m.dueDate ? null : Math.max(0, daysFromToday(m.dueDate)) + 1 };
  if (isMoney(m)) {
    if (!m.overdue) {
      // The day after its date it's overdue. A renewal from an email isn't: it's over then.
      const canBeLate = Boolean(m.dueDate) && daysFromToday(m.dueDate) >= 0 && (isPayment(m) || ['reminder', 'made'].includes(m.source));
      return canBeLate ? { ...NOTHING, nextIn: daysFromToday(m.dueDate) + 1 } : NOTHING;
    }
    const days = daysSince(m.dueDate);
    const isLong = days >= WANTED.overdueExtraDays;
    return {
      stars: (CATEGORIES[m.category].stars || 1) + (isLong ? 1 : 0), why: m.category === 'debt' ? 'debt' : 'overdue', days,
      nextIn: isLong ? null : WANTED.overdueExtraDays - days,
    };
  }
  // Only reminders, a heist's steps and what I made on the map stay until they're done. Without a date there is no deadline to miss.
  if (!['reminder', 'heist', 'made'].includes(m.source) || !m.dueDate) return NOTHING;
  const days = daysSince(m.dueDate);
  const isIgnored = days >= WANTED.ignoredDays;
  const later = Math.max(0, daysFromToday(m.dueDate));
  return { stars: isIgnored ? 1 : 0, why: 'ignored', days, nextIn: isIgnored ? null : WANTED.ignoredDays - days + later };
}

export const wantedLevel = (missions) =>
  Math.min(MAX_STARS, missions.filter((m) => !m.upcoming && !isDone(m.id)).reduce((level, m) => level + heatOf(m).stars, 0));

// What's waiting in the safehouse: the overdue ones first, the upcoming ones and cold cases last.
export const inSafehouse = (missions) => byChapter(missions.filter((m) => m.atHome && !isDone(m.id)))
  .flatMap((chapter) => chapter.missions);
// And at the office: the work there, and "Clock in" once I've been there today.
export const inOffice = (missions) => byChapter(missions.filter((m) => (m.atOffice || (m.shift && hasLocation(m))) && !isDone(m.id)))
  .flatMap((chapter) => chapter.missions);

export function byChapter(missions) {
  return CHAPTERS
    .map((chapter) => ({
      ...chapter,
      missions: missions
        .filter((m) => m.chapter === chapter.id)
        .sort((a, b) => sortKey(a).localeCompare(sortKey(b))),
    }))
    .filter((chapter) => chapter.missions.length);
}
const sortKey = (m) => (m.overdue ? m.dueDate || '' : `${m.upcoming ? m.dueDate : ''}${m.time || '99:99'}`);

// "14:30 · Nørrebro", "2 days overdue · Nørrebro", "Due Wed 16 Dec · At home"
export function whenWhere(m) {
  return [when(m), whereIs(m)].filter(Boolean).join(' · ');
}
export const whereIs = (m) => m.area || (m.atHome || m.atOffice ? m.place : null);

// "Tomorrow" or "Wed 16 Dec", for an upcoming one
export const countdown = (m) => (daysFromToday(m.dueDate) === 1 ? 'Tomorrow' : shortDate(m.dueDate));

// The next plan with a friend, today or in the 7 days after: { title, day }, or null
export function nextPlan(missions) {
  const [m] = missions
    .filter((p) => p.category === 'plans' && p.dueDate && !isDone(p.id) && daysFromToday(p.dueDate) >= 0 && daysFromToday(p.dueDate) <= 7)
    .sort((a, b) => planKey(a).localeCompare(planKey(b)));
  return m ? { title: m.title, day: daysFromToday(m.dueDate) === 0 ? 'Today' : countdown(m) } : null;
}
const planKey = (m) => `${m.dueDate.slice(0, 10)}${m.time || '99:99'}`;

// "Thu", or "25 Dec" when that weekday could also be today
export function dayLabel(m) {
  const isWeekAway = daysFromToday(m.dueDate) >= 7;
  return parseDay(m.dueDate).toLocaleDateString('en-GB', isWeekAway ? { day: 'numeric', month: 'short' } : { weekday: 'short' });
}

// "Fri 25 Dec"
const shortDate = (iso) => parseDay(iso)
  .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

function when(m) {
  if (m.upcoming) return m.leave ? leaveText(m) : m.time;
  const days = m.dueDate ? daysFromToday(m.dueDate) : 0;
  if (m.overdue) return days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} overdue` : 'Overdue';
  if (m.leave) return leaveText(m);
  if (m.shift) return `${m.shift.from}–${m.shift.to}`;
  if (days > 0) return `Due ${shortDate(m.dueDate)}`;
  if (m.time) return m.time;
  return 'Any time today';
}

// Parse as local midnight; new Date('2026-01-31') would be UTC.
function parseDay(iso) {
  const [y, mo, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, mo - 1, d);
}
function daysFromToday(iso) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseDay(iso) - today) / 86400000);
}
