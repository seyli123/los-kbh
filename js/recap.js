// The weekly recap, "Mission passed": six objectives for the week from Monday to Sunday, a medal, the
// Respect I gained and what I spent. It shows once, the first time I open the app after Sunday at 20:00, or
// later. The rules are pure, so they're easy to test; the screen is recap-screen.js.
//
// Where it comes from: the days of my character (collect in character.js), with how many missions I finished
// and which meals I logged each day; the wanted level when the week began and on Sunday at 20:00 (`weeks` in
// the script's answer, or what this browser saw); and my cash's log for what I spent.
import { addDays, bossRespect, sharkRespect, dayOf, MEALS, momentOf, startOf } from './character.js';
import { CHARACTER, RECAP } from './config.js';
import { weekBosses } from './boss.js';
import { weekHeist } from './heist.js';
import { nameOf, outgoing } from './money.js';
import { read, write } from './storage.js';
import { isLive } from './sync.js';

const RECAP_KEYS = { demo: 'missions.recaps.demo.v1', live: 'missions.recaps.v1' }; // { since, list }
const STAR_KEYS = { demo: 'missions.weekstars.demo.v1', live: 'missions.weekstars.v1' }; // what this browser saw
const STAR_WEEKS = 6;
const RULES = 2; // of the medals and what counts. A recap keeps the ones it was made with

export { momentOf };

const weekdayOf = (day) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday is 0
export const mondayOf = (day) => addDays(day, -weekdayOf(day));
// When the week that begins on `monday` is over: Sunday at 20:00
export const endOf = (monday) => momentOf(addDays(monday, 6), RECAP.endsAt);

// The Monday of the last week that is over at `now`: this one from Sunday at 20:00, else the one before.
export function lastWeek(now) {
  const monday = mondayOf(dayOf(now));
  return new Date(now).toISOString() >= endOf(monday) ? monday : addDays(monday, -7);
}

// The ISO week number: the week with the year's first Thursday is week 1.
export function weekNumber(monday) {
  const thursday = new Date(`${addDays(monday, 3)}T12:00:00Z`);
  const first = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1, 12));
  return Math.floor((thursday - first) / 86400000 / 7) + 1;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateOf = (day) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
// "14 – 20 Dec", or "28 Dec – 3 Jan"
export function spanOf(monday) {
  const sunday = addDays(monday, 6);
  return monday.slice(5, 7) === sunday.slice(5, 7) ? `${Number(monday.slice(8))} – ${dateOf(sunday)}` : `${dateOf(monday)} – ${dateOf(sunday)}`;
}
const dayLabel = (day) => `${DAYS[weekdayOf(day)]} ${Number(day.slice(8))}`;

export const starsText = (n) => (n > 0 ? '★'.repeat(n) : '0');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const kr = (n) => `${Math.round(n).toLocaleString('en-US')} kr`;

export const medalOf = (missed) => RECAP.medals.find((medal) => missed <= medal.missed) || RECAP.none;

// The recap of the week that begins on `monday`.
// `days`: { "2026-12-14": { missions, gym, meals: ["breakfast", …], plans, pay, paylate, off } }
// `week`: { start, end, overdue } from the script or this browser; what's missing comes from now:
// `starsNow`, and `overdueNow`, the payments that are overdue now and were before Sunday.
// An objective's `passed` is null when it doesn't count that week: neither done nor missed.
// `entries`: my cash's log. `heists`: my savings goals. `past`: the recaps before, for "best week this month".
export function recapOf({ monday, days, week = {}, starsNow = 0, overdueNow = 0, entries = [], heists = [], past = [], now = new Date() }) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const facts = dates.map((day) => ({ day, ...days[day] }));
  const sum = (key) => facts.reduce((n, f) => n + (f[key] || 0), 0);

  const missions = sum('missions');
  const gymDays = facts.filter((f) => f.gym);
  const tripDays = facts.filter((f) => f.off === 'trip');
  // Like stats in character.js: a week with 3 or more days of a trip has no gym goal.
  const isPaused = gymDays.length < CHARACTER.gymGoal && tripDays.length >= CHARACTER.tripPauses;
  const fullDays = facts.filter((f) => MEALS.every((meal) => f.meals?.includes(meal)));
  const plans = sum('plans');
  const [onTime, late] = [sum('pay'), sum('paylate')];
  const left = week.overdue ?? overdueNow;
  const [start, end] = [week.start ?? null, week.end ?? starsNow];

  const from = startOf(monday);
  const to = startOf(addDays(monday, 7));
  const spending = entries.filter((e) => e.at >= from && e.at < to && outgoing(e) > 0);
  const paid = entries.filter((e) => !e.undone && e.at >= from && e.at < to && ['clear', 'paid'].includes(e.kind));

  const objectives = [
    {
      id: 'missions', label: `Clear ${RECAP.missions} missions`, passed: missions >= RECAP.missions, value: `${missions} / ${RECAP.missions}`,
      rows: facts.map((f) => ({ label: dayLabel(f.day), value: f.missions ? plural(f.missions, 'mission') : '—', passed: f.missions > 0 })),
    },
    {
      id: 'gym', label: `Hit the gym ${CHARACTER.gymGoal} times`, passed: isPaused ? null : gymDays.length >= CHARACTER.gymGoal,
      value: isPaused ? 'Trip' : `${gymDays.length} / ${CHARACTER.gymGoal}`,
      rows: facts.map((f) => ({ label: dayLabel(f.day), value: f.gym ? 'Gym' : f.off === 'trip' ? 'Trip' : '—', passed: Boolean(f.gym) })),
    },
    {
      id: 'meals', label: `Three meals, ${RECAP.mealDays} days`, passed: fullDays.length >= RECAP.mealDays, value: `${fullDays.length} / 7`,
      rows: facts.map((f) => {
        const eaten = MEALS.filter((meal) => f.meals?.includes(meal));
        const text = eaten.length ? eaten.join(', ') : '—';
        return { label: dayLabel(f.day), value: text[0].toUpperCase() + text.slice(1), passed: eaten.length === MEALS.length };
      }),
    },
    {
      id: 'plans', label: 'See the crew', passed: plans >= RECAP.plans, value: plural(plans, 'plan'),
      rows: facts.filter((f) => f.plans).map((f) => ({ label: dayLabel(f.day), value: plural(f.plans, 'plan'), passed: true })),
      empty: 'No plans finished this week',
    },
    {
      id: 'payments', label: 'Every payment on time', passed: late + left === 0,
      value: late + left ? `${late + left} overdue` : `${onTime} cleared`,
      rows: [
        ...paid.map((e) => ({ label: e.name || 'Payment', value: kr(e.amount), passed: !e.late })),
        ...(paid.length ? [] : [{ label: 'Paid on time', value: String(onTime), passed: true }]),
        ...(late ? [{ label: 'Paid when overdue', value: String(late), passed: false }] : []),
        { label: `Overdue on Sunday at ${RECAP.endsAt}`, value: String(left), passed: left === 0 },
      ],
    },
    {
      id: 'wanted', label: 'Lose the wanted level', passed: end === 0,
      value: start === null ? starsText(end) : start === 0 && end === 0 ? 'Clean' : `${starsText(start)} → ${starsText(end)}`,
      rows: [
        { label: 'When the week began', value: start === null ? 'Not known' : starsText(start), passed: start === 0 },
        { label: week.end === undefined ? 'Now' : `Sunday at ${RECAP.endsAt}`, value: starsText(end), passed: end === 0 },
      ],
    },
  ];

  const passed = objectives.filter((o) => o.passed).length;
  const total = objectives.filter((o) => o.passed !== null).length;
  const missed = total - passed;
  const medal = medalOf(missed);
  const month = addDays(monday, 6).slice(0, 7);
  const others = past.filter((r) => r.monday !== monday && addDays(r.monday, 6).slice(0, 7) === month && r.monday < monday);
  return {
    monday, number: weekNumber(monday), span: spanOf(monday), passed, total, medal: medal.id, rules: RULES,
    isBest: medal !== RECAP.none && others.length > 0 && others.every((r) => { const theirs = (r.total ?? objectives.length) - r.passed; return missed < theirs || (missed === theirs && passed > r.passed); }),
    objectives,
    respect: plans * CHARACTER.perPlan + onTime * CHARACTER.perPay + late * CHARACTER.perLatePay
      + dates.reduce((n, day) => n + bossRespect(days[day] || {}) + sharkRespect(days[day] || {}), 0),
    bosses: weekBosses(days, monday), // under the objectives, not one of them
    heist: weekHeist({ heists, entries, from, to }), // and neither is this
    spent: Math.round(spending.reduce((n, e) => n + outgoing(e), 0)),
    spending: spending.map((e) => ({ label: nameOf(e), value: kr(outgoing(e)) })),
    at: new Date(now).toISOString(),
  };
}

/* ---------- On this phone ---------- */

const recapKey = () => RECAP_KEYS[isLive() ? 'live' : 'demo'];
const starKey = () => STAR_KEYS[isLive() ? 'live' : 'demo'];
const saved = () => read(recapKey());

// The week to show now, or null. The very first time, nothing: a week that was over before this version
// came has nothing of what it needs. One I tapped CONTINUE on never shows again.
export function dueWeek(now = new Date()) {
  const at = new Date(now).toISOString();
  const kept = saved();
  if (!kept) { write(recapKey(), { since: at, list: [] }); return null; }
  const monday = lastWeek(now);
  if (endOf(monday) <= kept.since) return null;
  return kept.list.some((r) => r.monday === monday && r.continued) ? null : monday;
}

export const pastRecaps = () => saved()?.list || [];
// One made with older rules, for when it comes back because I didn't tap CONTINUE: it stays as it was
export const olderRecap = (monday) => pastRecaps().find((r) => r.monday === monday && r.rules !== RULES) || null;
export const lastRecap = () => pastRecaps().at(-1) || null;

export function keepRecap(recap) {
  const kept = saved() || { since: recap.at, list: [] };
  const list = [...kept.list.filter((r) => r.monday !== recap.monday), recap].sort((a, b) => a.monday.localeCompare(b.monday));
  write(recapKey(), { ...kept, list: list.slice(-RECAP.keep) });
}
export function continueRecap(monday) {
  const kept = saved();
  if (!kept) return;
  write(recapKey(), { ...kept, list: kept.list.map((r) => (r.monday === monday ? { ...r, continued: true } : r)) });
}

// What this browser saw of the wanted level, for a script that doesn't tell (`weeks`) and the demo: the
// first level of each week, and the one on Sunday from 20:00, with the payments overdue then.
export function noteStars(now, stars, overdue) {
  const monday = mondayOf(dayOf(now));
  const seen = read(starKey()) || {};
  const week = { ...seen[monday] };
  if (!('start' in week)) week.start = stars;
  if (new Date(now).toISOString() >= endOf(monday) && !('end' in week)) Object.assign(week, { end: stars, overdue });
  if (JSON.stringify(week) === JSON.stringify(seen[monday])) return;
  const weeks = Object.entries({ ...seen, [monday]: week }).sort(([a], [b]) => a.localeCompare(b)).slice(-STAR_WEEKS);
  write(starKey(), Object.fromEntries(weeks));
}
// The script's wins, because it looks every 30 minutes, also while the app is closed.
export const starsOf = (monday, fromScript) => ({ ...(read(starKey()) || {})[monday], ...fromScript?.[monday] });
