// Where missions come from, and everything we work out about them.
import { CATEGORIES, CHAPTERS, MAX_STARS } from './config.js';
import { isDone } from './store.js';
import { sampleMissions } from './sample-data.js';

// Phase 2 swaps this for the Apps Script fetch. Nothing else needs to change.
export async function loadMissions() {
  return sampleMissions().map(normalise);
}

function normalise(m) {
  const category = Object.hasOwn(CATEGORIES, m.category) ? m.category : 'other';
  const chapter = m.overdue ? 'heat'
    : CHAPTERS.some((c) => c.id === m.chapter && c.id !== 'heat') ? m.chapter
    : 'anytime';
  const reward = Number.isFinite(m.reward) ? m.reward : CATEGORIES[category].reward;
  return { ...m, category, chapter, reward };
}

export const hasLocation = (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng);
export const countLeft = (missions) => missions.filter((m) => !isDone(m.id)).length;
export const wantedLevel = (missions) =>
  Math.min(MAX_STARS, missions.filter((m) => m.overdue && !isDone(m.id)).length);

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
