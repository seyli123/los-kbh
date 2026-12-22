// The next mission, for the card at the bottom of the map: the order, when to leave, and what comes after today.
// Only rules, so it's easy to test. next-card.js draws it.
import { fold } from './abroad.js';
import { NEXT } from './config.js';
import { transitMinutes, travelMinutes } from './geo.js';
import { byChapter, countdown, hasLocation, isDueToday, whenWhere } from './missions.js';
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
  return way ? left - way : null; // null is too far, and 0 is that I'm there already
}

// More than half an hour before one with a time: too early for a big Done
export function isEarly(m, now = new Date()) {
  if (!m.time || m.overdue) return false;
  if (!isDueToday(m)) return Boolean(m.upcoming);
  const [hours, minutes] = m.time.split(':').map(Number);
  return hours * 60 + minutes - (now.getHours() * 60 + now.getMinutes()) > NEXT.doneMinutes;
}

// The one I have to leave for within half an hour goes first, also when something from this morning is still open: { list, leaving }.
// `minutesOf(m)` is minutesToLeave.
export function leavingFirst(list, minutesOf) {
  const leaving = list.find((m) => { const minutes = minutesOf(m); return minutes !== null && minutes <= NEXT.leaveMinutes; }) || null;
  return { list: leaving ? [leaving, ...list.filter((m) => m !== leaving)] : list, leaving };
}

// The title on the small card. On a trip "Concert in Lisbon" is "Concert", because the map says where I am.
export function shortTitle(title, trip) {
  const [, start, end] = (trip?.isNow && title.match(/^(.*\S)\s+in\s+(\S.*?)[\s.!]*$/iu)) || [];
  return start && fold(end) === fold(trip.place) ? start : title;
}

// The small line on the card: "18:00 · Next", "Anytime", "3 days overdue", "Today's boss"
export function kickerOf(m, { isFirst = false, isBoss = false } = {}) {
  if (isBoss) return [m.overdue ? null : m.time, 'Today’s boss'].filter(Boolean).join(' · ');
  const when = whenWhere({ ...m, area: null, place: null, atHome: false, atOffice: false });
  return when === 'Any time today' ? 'Anytime' : [when, isFirst && !m.overdue && isDueToday(m) && 'Next'].filter(Boolean).join(' · ');
}

// "17:48", or "now" when it has passed
export function leaveAtText(minutes, now = new Date()) {
  if (minutes === null) return null;
  if (minutes <= 0) return 'Leave now';
  return `Leave at ${new Date(now.getTime() + minutes * 60000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
}

// "Leave in 12 min", "Leave in 3 h 20", "Leave now"
export function leaveInText(minutes) {
  if (minutes === null) return null;
  if (minutes <= 0) return 'Leave now';
  if (minutes < 60) return `Leave in ${minutes} min`;
  const rest = minutes % 60;
  return `Leave in ${Math.floor(minutes / 60)} h${rest ? ` ${String(rest).padStart(2, '0')}` : ''}`;
}
