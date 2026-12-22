// Why the cops are looking for me: the missions behind the wanted level, in words, and when the lights and
// BUSTED show. How many stars each gives is heatOf in missions.js. No DOM here, see wanted-screen.js.
import { dayOf } from './character.js';
import { MAX_STARS, WANTED } from './config.js';
import { heatOf, moneyOf } from './missions.js';
import { whyMission } from './shark.js';
import { isDone } from './store.js';

// { list, waiting, nextIn, total }. Each has the mission and what heatOf says.
//   list     what gives stars, the most first, and then the longest
//   waiting  the chore that is closest to its first star, or null
//   nextIn   the days until the next star, from anything, or null
//   total    all stars together, which can be more than MAX_STARS
export function heat(missions) {
  const all = missions.filter((m) => !isDone(m.id)).map((mission) => ({ mission, ...heatOf(mission) }));
  const list = all.filter((h) => h.stars && !h.mission.upcoming).sort((a, b) => b.stars - a.stars || b.days - a.days);
  const waiting = all.filter((h) => h.why === 'ignored' && !h.stars && h.days > 0 && !h.mission.upcoming).sort((a, b) => a.nextIn - b.nextIn)[0] || null;
  const next = all.map((h) => h.nextIn).filter((n) => n !== null);
  return { list, waiting, nextIn: next.length ? Math.min(...next) : null, total: list.reduce((sum, h) => sum + h.stars, 0) };
}

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;

// "Overdue 9 days · 650 kr", "Debt collection · counts double", "Ignored 8 days", with when its next star comes
export function reasonText({ mission, why, days: n, nextIn }) {
  const isLong = nextIn === null;
  return [
    ...(mission.shark ? [whyMission(mission, dayOf(new Date()))]
      : why === 'debt' ? ['Debt collection', 'counts double', isLong && `${days(n)} late`]
      : why === 'overdue' ? [n ? `Overdue ${days(n)}` : 'Overdue', moneyOf(mission)]
        : [`Ignored ${days(n)}`]),
    nextIn !== null && `next star in ${days(nextIn)}`,
  ].filter(Boolean).join(' · ');
}
// "Ignored 7 days → no star yet, 1 more day"
export const waitingText = ({ days: n, nextIn }) => `Ignored ${days(n)} → no star yet, ${nextIn} more ${nextIn === 1 ? 'day' : 'days'}`;
// Null when there is none to come, or no room for it: 5 is the most
export const nextText = ({ nextIn, total }) => (nextIn === null || total >= MAX_STARS ? null : `Next star in ${days(nextIn)}`);

// "3 things have the cops looking for you. Clear one to lose a star." With more than 5 stars' worth, one can be too
// few to see a star go, so then it says how much there is.
export function countText({ list, total }) {
  const who = `${list.length} ${list.length === 1 ? 'thing has' : 'things have'} the cops looking for you.`;
  return `${who} ${surplusText({ total }) || `Clear ${list.length === 1 ? 'it' : 'one'} to lose a star.`}`;
}
export const surplusText = ({ total }) => (total > MAX_STARS ? `That’s ${total} stars’ worth, and ${MAX_STARS} is the most.` : null);

/* ---------- When ---------- */

export const hasLights = (level) => level >= WANTED.lightsFrom;
// `seen` is the last day it showed
export const isBustedDue = (level, seen, today) => level >= MAX_STARS && seen !== today;
