// Where missions come from, and everything we work out about them.
import { CATEGORIES, CHAPTERS, MAX_STARS } from './config.js';
import { areaOf, findPlace, partsOf } from './places.js';
import { doneAt, isDone } from './store.js';
import { sampleMissions } from './sample-data.js';
import { getCached, isLive } from './sync.js';

// What we have right now: the last sync, or the demo. sync() in sync.js fetches new ones.
export function loadMissions() {
  const missions = isLive() ? getCached()?.missions || [] : sampleMissions();
  return missions.map(normalise).filter(isCurrent);
}

// Finished missions stay for the rest of the day. Yesterday's appointments can
// still be in the last sync when the phone is offline.
function isCurrent(m) {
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
  const chapter = m.overdue ? 'heat'
    : CHAPTERS.some((c) => c.id === m.chapter && c.id !== 'heat') ? m.chapter
    : 'anytime';
  const reward = Number.isFinite(m.reward) ? m.reward : CATEGORIES[category].reward + (Number(m.bonus) || 0);
  return { ...m, ...located(m), id, ids, category, chapter, reward };
}

export const hasLocation = (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng);
export const countLeft = (missions) => missions.filter((m) => !isDone(m.id)).length;
export const wantedLevel = (missions) =>
  Math.min(MAX_STARS, missions
    .filter((m) => m.overdue && !isDone(m.id))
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
const sortKey = (m) => (m.overdue ? m.dueDate || '' : m.time || '99:99');

// "14:30 · Nørrebro", "2 days overdue · Nørrebro", "Due Wed 16 Dec"
export function whenWhere(m) {
  return [when(m), m.area].filter(Boolean).join(' · ');
}

function when(m) {
  const days = m.dueDate ? daysFromToday(m.dueDate) : 0;
  if (m.overdue) return days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} overdue` : 'Overdue';
  if (m.time) return m.time;
  if (days > 0) {
    const date = parseDay(m.dueDate).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    return `Due ${date.replace(',', '')}`;
  }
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
