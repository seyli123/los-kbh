// The safehouse's rules, without the microphone or the screen: what I picked in Save game, the evening, the
// wake window, when the alarm rings, which day a night counts for, and the morning's objectives and medal.
// night.js records the night, safehouse-screen.js shows it. Tested in tests/safehouse.test.mjs.
//
// The evening and the alarm go by the phone's clock, because an alarm abroad has to ring at 05:00 there. The day
// a night counts for is Copenhagen's, like the rest of the character and the script.
import { dayOf, sleepScore } from './character.js';
import { SAFEHOUSE as S, SENSITIVITY, SLEEP_SOUNDS, WAKE_TONES } from './config.js';
import { read, write } from './storage.js';

const KEY = 'missions.safehouse.v1'; // what I picked, on this phone only, for the demo and my own game alike

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const CHECKS = {
  bedtime: (v) => CLOCK.test(v), wakeFrom: (v) => CLOCK.test(v), wakeTo: (v) => CLOCK.test(v),
  sensitivity: (v) => Object.hasOwn(SENSITIVITY, v), sound: (v) => Object.hasOwn(SLEEP_SOUNDS, v), tone: (v) => Object.hasOwn(WAKE_TONES, v),
  before: (v) => S.choices.before.includes(v), silence: (v) => S.choices.silence.includes(v), keepDays: (v) => S.choices.keepDays.includes(v),
  debug: (v) => typeof v === 'boolean',
};
// Only what makes sense: anything else is the default
const valid = (saved) => Object.fromEntries(Object.entries(saved || {}).filter(([name, value]) => CHECKS[name]?.(value)));
export const getChoices = () => ({ ...S.defaults, ...valid(read(KEY)) });
export const setChoices = (change) => write(KEY, { ...getChoices(), ...valid(change) });

// The next or the one before in a list, for ‹ and ›
export function step(list, value, by) {
  const keys = Array.isArray(list) ? list : Object.keys(list);
  const i = keys.indexOf(value);
  return keys[(Math.max(i, 0) + by + keys.length) % keys.length];
}

/* ---------- Clocks ---------- */

const minutesOf = (clock) => { const [h, m] = clock.split(':').map(Number); return h * 60 + m; };
const pad = (n) => String(n).padStart(2, '0');
// "05:07", by the phone's clock
export const clockOf = (at) => { const d = new Date(at); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

// From eveningFrom until eveningTo the next morning: the card on the Character tab
export function isEvening(now = new Date()) {
  const t = now.getHours() * 60 + now.getMinutes();
  const from = minutesOf(S.eveningFrom);
  const to = minutesOf(S.eveningTo);
  return from <= to ? t >= from && t < to : t >= from || t < to;
}

// From the bedtime to the start of the wake window, in minutes, also past midnight
export const plannedMinutes = ({ bedtime, wakeFrom }) => (minutesOf(wakeFrom) - minutesOf(bedtime) + 1440) % 1440;
// "5h 20m"
export const hoursText = (minutes) => `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${pad(minutes % 60)}m` : ''}`;

// The first `clock` after the moment `after`, by the phone's clock, in ms
function next(clock, after) {
  const [h, m] = clock.split(':').map(Number);
  const at = new Date(after);
  at.setHours(h, m, 0, 0);
  if (at.getTime() <= after) at.setDate(at.getDate() + 1);
  return at.getTime();
}
// The wake window after going to sleep at `start`: { from, to } in ms. A window that ends before it begins runs
// past midnight.
export function wakeWindow(start, { wakeFrom, wakeTo }) {
  const from = next(wakeFrom, start);
  return { from, to: next(wakeTo, from - 1) };
}

// The alarm rings at the first sound once the window is open, or at its end. `lastStir` is the last moment the
// room was louder than the trigger line, or null.
export function shouldRing(now, window, lastStir) {
  if (!window) return false;
  if (now >= window.to) return true;
  return now >= window.from && lastStir !== null && lastStir >= window.from && now - lastStir < S.stirSeconds * 1000;
}

/* ---------- The night, and the morning after it ---------- */

// A night: { id, start, end, window, rungAt, gaps: [{ from, to }], sounds, cut, status }, all times in ms.
// From SAVE & SLEEP to End night or I'M AWAKE, minus nothing for now. The clips keep their times, so a smarter
// guess can come later.
export const hoursOf = (night) => Math.max(0, Math.round((night.end - night.start) / 36000) / 100);
// Under an hour it isn't a night, so a mistake at 23:30 doesn't become my sleep. Its tapes stay.
export const counts = (night) => hoursOf(night) >= S.minHours;
// What it adds to my sleep: { day, hours }, or null for a cancelled night, which leaves that day's sleep as it is
export const sleepOf = (night) => (counts(night) ? { day: nightDay(night), hours: hoursOf(night) } : null);
// The day it counts for: the day it ends in Copenhagen, like the script's 18:00-to-18:00 nights
export const nightDay = (night) => dayOf(night.end);

const GRACE = 5 * 60000; // I'M AWAKE this soon after the alarm is still waking up in the window
export function wokeInWindow(night) {
  if (!night.window) return false;
  if (night.rungAt) return night.end - night.rungAt <= GRACE;
  return night.end >= night.window.from && night.end <= night.window.to;
}

// The end-of-mission list: { hours, score, woke, inWindow, sounds, objectives, passed, medal, counts }. A cancelled night
// (`counts` is false) has nothing to score.
export function morningOf(night) {
  const hours = hoursOf(night);
  const inWindow = wokeInWindow(night);
  if (!counts(night)) return { hours, inWindow, objectives: [], passed: 0, counts: false, score: null, woke: clockOf(night.end), sounds: night.sounds, medal: null };
  const objectives = [
    { id: 'hours', label: `Sleep ${S.goalHours} h`, passed: hours >= S.goalHours },
    { id: 'window', label: 'Wake inside the window', passed: inWindow },
    { id: 'quiet', label: 'Quiet night', passed: night.sounds <= S.quietSounds },
  ];
  const passed = objectives.filter((o) => o.passed).length;
  return {
    hours, inWindow, objectives, passed, counts: true,
    score: Math.round(sleepScore(hours)),
    woke: clockOf(night.end),
    sounds: night.sounds,
    medal: S.medals.find((m) => passed >= m.from) || S.none,
  };
}

// "5H 23M"
export function asleepText(hours) {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}H ${pad(minutes % 60)}M`;
}

// When recording paused, for the morning: "Recording paused 02:10–02:14." Never as a fault.
export function pausedText(night) {
  const gaps = (night.gaps || []).filter((g) => g.to - g.from >= 60000);
  const parts = gaps.map((g) => `${clockOf(g.from)}–${clockOf(g.to)}`);
  const lines = [];
  if (parts.length) lines.push(`Recording paused ${parts.join(', ')}, while the screen was off.`);
  if (night.cut) lines.push(`The app closed at ${clockOf(night.end)}, so the night ends there.`);
  return lines.join(' ');
}

// A night that the app didn't see end: it was closed, or the phone restarted. Before the end of its wake window
// it can go on; after it, it ends at the last moment the app saw it.
export const canGoOn = (night, now) => Boolean(night.window) && now < night.window.to;
export const cutOff = (night) => ({ ...night, end: Math.max(night.lastSeen || night.start, night.start), cut: true, status: 'done' });

// Nights older than `keepDays` go, with their tapes
export const isOld = (night, keepDays, now) => night.status === 'done' && now - night.start > keepDays * 86400000;

// A night's dates for the tapes: "SUN 20 → MON 21"
export function spanText(night) {
  const day = (at) => new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }).toUpperCase().replace(',', '');
  const [from, to] = [day(night.start), day(night.end || night.start)];
  return from === to ? from : `${from} → ${to}`;
}
// "0:10"
export const lengthText = (ms) => { const s = Math.max(1, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

// The bars of a waveform: the loudest of each part, from 0 (the room) to 1
export function bars(levels, n = 28) {
  if (!levels?.length) return Array(n).fill(0.15);
  const low = Math.min(...levels);
  const high = Math.max(...levels, low + 12);
  return Array.from({ length: n }, (_, i) => {
    const part = levels.slice(Math.floor((i * levels.length) / n), Math.max(Math.floor(((i + 1) * levels.length) / n), Math.floor((i * levels.length) / n) + 1));
    return Math.max(0.15, (Math.max(...part) - low) / (high - low));
  });
}
