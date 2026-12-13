// Where missions come from, and everything we work out about them.
import { CATEGORIES, CHAPTERS, MAX_STARS } from './config.js';
import { areaOf, findPlace, partsOf, tidyAddress } from './places.js';
import { doneAt, isDone, isDropped } from './store.js';
import { SAMPLE_HOME, sampleMissions } from './sample-data.js';
import { getCached, getHome, isLive } from './sync.js';

// What we have right now: the last sync, or the demo. sync() in sync.js fetches new ones.
export function loadMissions() {
  const { missions = [], upcoming = [] } = (isLive() ? getCached() : sampleMissions()) || {};
  return [
    ...missions.map(normalise),
    ...upcoming.map(comingUp).filter(Boolean),
  ].filter(isCurrent);
}

// Plans and appointments of the next 7 days. Whether one is still to come depends on today's
// date and not on the last sync, so it also turns into a normal mission without internet.
function comingUp(m) {
  const mission = normalise(m);
  const days = daysFromToday(m.dueDate);
  if (days < 0 || (days > 0 && isDone(mission.id))) return null;
  return days ? { ...mission, upcoming: true, chapter: 'upcoming' } : mission;
}

// The safehouse: { lat, lng, area }, or null if I didn't fill in my address or nobody knows it.
export const homeLookup = () => (isLive() && getHome() ? tidyAddress(getHome()) : null);
export const homeSpot = () => (isLive() ? homeLookup() && findPlace(homeLookup()) : SAMPLE_HOME);

// Finished missions stay for the rest of the day. Yesterday's appointments can
// still be in the last sync when the phone is offline.
function isCurrent(m) {
  if (isDropped(m.id)) return false;
  const finished = doneAt(m.id);
  if (finished) return finished.toDateString() === new Date().toDateString();
  return m.overdue || !m.time || !m.dueDate || daysFromToday(m.dueDate) >= 0;
}

// My real missions come with an address. The demo already has coordinates.
function located(m) {
  if (!m.address || hasLocation(m)) return {};
  const spot = findPlace(m.address);
  const area = m.area || areaOf(partsOf(m.address).postcode) || spot?.area || null;
  return { lat: spot?.lat ?? null, lng: spot?.lng ?? null, area };
}

function normalise(m) {
  // The same errand can come back under another id, e.g. first from an email and
  // then from the calendar. Use the id it was finished under.
  const ids = [m.id, ...(m.aliases || [])];
  const id = ids.find(isDone) ?? m.id;
  const category = Object.hasOwn(CATEGORIES, m.category) ? m.category : 'other';
  const cold = Boolean(m.overdue && m.cold);
  const chapter = cold ? 'cold' : m.overdue ? 'heat'
    : CHAPTERS.some((c) => c.id === m.chapter && !['heat', 'upcoming', 'cold'].includes(c.id)) ? m.chapter
    : 'anytime';
  const reward = Number.isFinite(m.reward) ? m.reward : CATEGORIES[category].reward + (Number(m.bonus) || 0);
  // Bills and the like need no trip, so on the map they are in the safehouse. An address that
  // nobody can find isn't at home, though.
  const atHome = !m.address && !hasLocation(m);
  // "Dinner with Robin, at home" would sound like I'm the one cooking.
  const noPlace = category === 'plans' ? 'No place yet' : 'At home';
  return { ...m, ...located(m), atHome, place: m.place || (atHome ? noPlace : null), id, ids, category, chapter, cold, reward };
}

export const hasLocation = (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng);
export const countLeft = (missions) => missions.filter((m) => !m.upcoming && !isDone(m.id)).length;

// Whether it raises the wanted level. A cold case doesn't, unless it's a debt. Same as in
// Code.gs.
export const isWanted = (m) => Boolean(m.overdue) && (!m.cold || m.category === 'debt');

// What's waiting at home: the overdue ones first, the upcoming ones and cold cases last.
export const inSafehouse = (missions) => byChapter(missions.filter((m) => m.atHome && !isDone(m.id)))
  .flatMap((chapter) => chapter.missions);
export const wantedLevel = (missions) =>
  Math.min(MAX_STARS, missions
    .filter((m) => isWanted(m) && !isDone(m.id))
    .reduce((level, m) => level + (CATEGORIES[m.category].stars || 1), 0));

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
export const whereIs = (m) => m.area || (m.atHome ? m.place : null);

// "In 4 days · Fri 25 Dec", for an upcoming one
export function countdown(m) {
  const days = daysFromToday(m.dueDate);
  return `${days === 1 ? 'Tomorrow' : `In ${days} days`} · ${shortDate(m.dueDate)}`;
}

// "Thu", or "25 Dec" when that weekday could also be today
export function dayLabel(m) {
  const isWeekAway = daysFromToday(m.dueDate) >= 7;
  return parseDay(m.dueDate).toLocaleDateString('en-GB', isWeekAway ? { day: 'numeric', month: 'short' } : { weekday: 'short' });
}

// "Fri 25 Dec"
const shortDate = (iso) => parseDay(iso)
  .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

function when(m) {
  if (m.upcoming) return m.time;
  const days = m.dueDate ? daysFromToday(m.dueDate) : 0;
  if (m.overdue) return days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} overdue` : 'Overdue';
  if (m.time) return m.time;
  if (days > 0) return `Due ${shortDate(m.dueDate)}`;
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
