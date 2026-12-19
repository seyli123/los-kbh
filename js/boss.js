// The daily boss. Code.gs picks one mission a day at 07:00 (pickBoss_) and sends it as `boss`:
// { date, id, ids, rule, days, status }, or { date, id: null } on a quiet day. The app only decides whether
// it's beaten: finished before 22:00 that day, by any route. Then it's +12 Respect instead of what the mission
// gives (stats in character.js), and one wanted star less for the rest of the day.
import { BOSS } from './config.js';
import { addDays, dayOf, momentOf } from './character.js';

// The moment it's `time` on `day` in Copenhagen, in ms
const at = (day, time) => Date.parse(momentOf(day, time));

export const bossIds = (boss) => (boss?.id ? boss.ids || [boss.id] : []);

// When and how it was beaten: { at, kind }, or null. `done` is { id: { at, kind, dropped } }.
export function beaten(boss, done) {
  if (!boss?.id) return null;
  const until = at(boss.date, BOSS.until);
  for (const id of bossIds(boss)) {
    const d = done[id];
    if (d && !d.dropped && dayOf(d.at) === boss.date && Date.parse(d.at) < until) return { at: d.at, kind: d.kind || null };
  }
  return null;
}

// What the day was for the character, for collect() in character.js: { date, status, kind }
export function bossDay(boss, done) {
  if (!boss?.id) return null;
  const hit = beaten(boss, done);
  return { date: boss.date, status: hit ? 'beaten' : 'picked', kind: hit?.kind || null };
}

// What today's boss is now:
//   none     no boss yet (before 07:00, an older script, or no sync today)
//   quiet    no boss today: "Quiet streets"
//   beaten   finished before 22:00
//   missed   22:00 has passed
//   gone     its mission isn't on the list any more. No other one is picked that day
//   active   with `mission`, the one on today's list
export function bossNow({ boss, done, missions, now = Date.now(), today = dayOf(now) }) {
  if (!boss || boss.date !== today) return { kind: 'none' };
  if (!boss.id) return { kind: 'quiet' };
  const hit = beaten(boss, done);
  if (hit) return { kind: 'beaten', boss, at: hit.at };
  if (now >= at(today, BOSS.until)) return { kind: 'missed', boss };
  const ids = new Set(bossIds(boss));
  const mission = missions.find((m) => !m.upcoming && (m.ids || [m.id]).some((id) => ids.has(id)));
  return mission ? { kind: 'active', boss, mission } : { kind: 'gone', boss };
}

// The wanted stars it takes off: one, for the rest of the day it was beaten
export const pardonOf = (state) => (state.kind === 'beaten' ? BOSS.pardon : 0);

// How much of 07:00 to 22:00 has gone, from 0 to 1, and the minutes left
export function clock(now, today = dayOf(now)) {
  const from = at(today, BOSS.from);
  const until = at(today, BOSS.until);
  return { gone: Math.min(1, Math.max(0, (now - from) / (until - from))), left: Math.max(0, Math.ceil((until - now) / 60000)) };
}
// "8 H 30 LEFT", "45 MIN LEFT"
export function leftText(minutes) {
  if (minutes < 60) return `${minutes} min left`;
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)} h${m ? ` ${String(m).padStart(2, '0')}` : ''} left`;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Why it's the boss: "Overdue 4 days", "Due tomorrow", "Waiting 6 days". With the app it came in, like the card.
export function whyText(boss, mission) {
  const days = Math.max(0, boss.days || 0);
  const why = boss.rule === 'overdue' ? (days ? `Overdue ${plural(days, 'day')}` : 'Overdue')
    : boss.rule === 'deadline' ? (days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} days`)
      : days ? `Waiting ${plural(days, 'day')}` : 'Waiting';
  return [why, mission?.via].filter(Boolean).join(' · ');
}

// "5 bosses down this month · 3-day streak", from the days of collect(). A day without a boss doesn't break
// the streak, a missed one does. Today only counts once it's beaten.
export function record(days, today) {
  const month = today.slice(0, 7);
  const beatenDays = Object.keys(days).filter((day) => days[day].boss === 'beaten' && day <= today);
  const down = beatenDays.filter((day) => day.startsWith(month)).length;
  let streak = 0;
  const known = Object.keys(days).filter((day) => days[day].boss && day <= today).sort().reverse();
  for (const day of known) {
    const { boss } = days[day];
    if (boss === 'beaten') streak += 1;
    else if (boss === 'missed' || (boss === 'picked' && day < today)) break;
  }
  return { down, streak };
}
export const recordText = ({ down, streak }) =>
  [`${down} ${down === 1 ? 'boss' : 'bosses'} down this month`, streak > 0 && `${streak}-day streak`].filter(Boolean).join(' · ');

// The bosses of the week from `monday`: { beaten, of }, for the recap
export function weekBosses(days, monday) {
  let beatenCount = 0;
  let of = 0;
  for (let i = 0; i < 7; i++) {
    const boss = days[addDays(monday, i)]?.boss;
    if (!boss) continue;
    of += 1;
    if (boss === 'beaten') beatenCount += 1;
  }
  return { beaten: beatenCount, of };
}
