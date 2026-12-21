// The next mission, for the card at the bottom of the map: the order, when to leave, and what comes after today.
// Only rules, so it's easy to test. next-card.js draws it.
import { transitMinutes, travelMinutes } from './geo.js';
import { byChapter, countdown, hasLocation, isDueToday } from './missions.js';
import { isDone } from './store.js';

// The time it's about. "Clock in" can only be finished when the working day is over, so until then it isn't next.
const timeOf = (m) => m.shift?.to || m.time;

// The open missions, the next one first: today's with a time, then today's boss, then the rest like in the list.
export function nextMissions(missions, boss = null) {
  const open = missions.filter((m) => !m.upcoming && !isDone(m.id));
  const timed = open.filter((m) => timeOf(m) && !m.overdue && isDueToday(m)).sort((a, b) => timeOf(a).localeCompare(timeOf(b)));
  const list = byChapter(open).flatMap((chapter) => chapter.missions);
  return [...new Set([...timed, ...list.filter((m) => m === boss), ...list])];
}

// The first one of the coming days: { title, day }, or null
export function firstUpcoming(missions) {
  const [chapter] = byChapter(missions.filter((m) => m.upcoming && !isDone(m.id)));
  return chapter ? { title: chapter.missions[0].title, day: countdown(chapter.missions[0]) } : null;
}

// The minutes until I have to leave, or null: only for one of today with a time, until that time. A flight's time is
// already when to leave home (leaveBy in missions.js); for the others the way there comes off, from `from` to `spot`.
export function minutesToLeave(m, { from, spot, now = new Date() }) {
  if (!m.time || m.shift || m.overdue || !isDueToday(m)) return null;
  const [hours, minutes] = m.time.split(':').map(Number);
  const left = hours * 60 + minutes - (now.getHours() * 60 + now.getMinutes());
  if (left < 0) return null;
  if (m.leave?.fromHome) return left;
  if (!from || !hasLocation(spot || {})) return null;
  const way = m.leave ? transitMinutes(from, spot) : travelMinutes(from, spot);
  return way === null ? null : left - way;
}

// "Leave in 12 min", "Leave in 3 h 20", "Leave now"
export function leaveInText(minutes) {
  if (minutes === null) return null;
  if (minutes <= 0) return 'Leave now';
  if (minutes < 60) return `Leave in ${minutes} min`;
  const rest = minutes % 60;
  return `Leave in ${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}
