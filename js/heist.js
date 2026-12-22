// A heist: a big savings goal, see "Heists" in Code.gs, which keeps it and counts the automatic cuts. Only sums and
// words here, so they're easy to test. A heist is { id, name, target, deadline, cut, autoCut, autoSince, steps, started, over },
// and its take is the sum of its entries in my cash: cut, extra, correction and prep.
import { addDays, dayOf } from './character.js';
import { CASH, HEIST } from './config.js';
import { paydayIn } from './money.js';

const PARTS = ['cut', 'extra', 'correction', 'prep'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const ore = (n) => Math.round(n * 100) / 100;

export const stepMission = (heist, step) => `heist-${heist.id}-${step.id}`;
export const prepId = (missionId) => `prep-${missionId}`;
export const activeOf = (heists) => heists.find((h) => !h.over) || null;

// What one entry puts in the take. A step paid from the savings pocket was in it already.
export const takeWorth = (e) => (e.undone || !PARTS.includes(e.kind) || e.pocket ? 0 : e.amount);
export const takeOf = (entries, id) => ore(entries.filter((e) => e.heist === id).reduce((sum, e) => sum + takeWorth(e), 0));

// The last thing that changed the take, for "Last change" on the board. The entries are in order.
export const lastChange = (entries, id) => entries.findLast((e) => e.heist === id && !e.undone && PARTS.includes(e.kind)) || null;

// The paydays after `after` and before `before`
export function paydaysBetween(after, before) {
  const [year, month] = after.split('-').map(Number);
  const [lastYear, lastMonth] = before.split('-').map(Number);
  const months = (lastYear - year) * 12 + lastMonth - month;
  return Array.from({ length: Math.max(0, months + 1) }, (_, i) => paydayIn(year + Math.floor((month - 1 + i) / 12), ((month - 1 + i) % 12) + 1))
    .filter((day) => day > after && day < before);
}

// (target − take) ÷ the paydays left before the deadline, rounded up so it's enough: { cut, left }. Without a payday
// left there is no cut.
export function suggestCut({ target, deadline }, take, today) {
  const { length: left } = paydaysBetween(today, deadline);
  return { left, cut: left ? Math.max(0, Math.ceil((target - take) / left)) : null };
}

// What a step really cost, once it's paid, or null
const paidFor = (entries, mission) => entries.find((e) => e.id === prepId(mission) && !e.undone)?.amount ?? null;

// Everything the board shows. `isDone(missionId)` tells which steps are done.
export function heistNow({ heist, entries, today, isDone = () => false, pausedSince = null }) {
  const take = takeOf(entries, heist.id);
  const started = heist.started || today;
  // Without the paydays that a loan shark took: nobody misses a cut there. The script notes them, and today's can still be on its way.
  const isSkipped = (day) => heist.skipped?.includes(day) || Boolean(pausedSince && day >= pausedSince && day <= today);
  const cutOf = (day) => entries.find((e) => e.id === `cut-${heist.id}-${day}` && !e.undone);
  const paydays = paydaysBetween(started, heist.deadline).filter((day) => cutOf(day) || !isSkipped(day));
  // From the day after: on payday itself, the salary and the cut can still come.
  const passed = paydays.filter((day) => day < today).length;
  const should = Math.min(heist.target, heist.cut * passed);
  const isHit = take >= heist.target;
  const next = paydays.find((day) => day > today || (day === today && !cutOf(day))) || null;
  const last = paydays.findLast((day) => day <= today);
  const steps = heist.steps.map((step) => ({ ...step, mission: stepMission(heist, step), isDone: Boolean(step.done) || isDone(stepMission(heist, step)), paid: paidFor(entries, stepMission(heist, step)) }));
  return {
    take, isHit, isPaused: Boolean(pausedSince), passed, next, steps, started,
    latest: lastChange(entries, heist.id),
    part: Math.min(1, Math.max(0, take / heist.target)),
    percent: Math.max(0, Math.floor((take / heist.target) * 100)),
    daysLeft: Math.max(0, daysBetween(today, heist.deadline)),
    short: ore(Math.max(0, should - take)),
    onTrack: take >= should,
    // Nothing was planned to be in yet, so it isn't on track or behind
    startsOn: take <= 0 && paydays[0] > today ? paydays[0] : null,
    done: steps.filter((step) => step.isDone).length,
    nextStep: steps.filter((step) => !step.isDone).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0] || null,
    // Without a transfer of its own, a payday that I didn't fund yet
    toFund: !pausedSince && !heist.autoCut && !isHit && last && !cutOf(last) && daysBetween(last, today) <= HEIST.fundDays ? last : null,
    ticks: ticksOf(heist, paydays, today),
  };
}

// The paydays on the bar: where the take should be then, so a full bar up to a tick is on track. Without a cut
// they are spread out evenly. { at: 0 to 1, label: "Jan", passed }. Not more labels than fit.
function ticksOf(heist, paydays, today) {
  const all = paydays.map((day, i) => ({
    at: heist.cut ? (heist.cut * (i + 1)) / heist.target : (i + 1) / paydays.length, label: MONTHS[Number(day.slice(5, 7)) - 1], passed: day <= today,
  }));
  const ticks = all.filter((tick, i) => i === 0 || all[i - 1].at < 1).map((tick) => ({ ...tick, at: Math.min(1, tick.at) }));
  const every = Math.ceil(ticks.length / HEIST.mostLabels);
  return ticks.map((tick, i) => (i % every ? { ...tick, label: '' } : tick));
}

// The cut on the PAYDAY banner, after the salary went in: { id, name, amount, after, on, canFund, payday }, or null.
// `spendable` is with the salary, and with the cut when that is in the log already. `on` is the payday when the salary
// came early, because the cut goes on the day itself.
export function paydayCut({ heist, entries, salary, spendable, today }) {
  if (!heist || heist.over) return null;
  const at = dayOf(salary.at);
  const payday = salary.from || paydaysBetween(addDays(at, -1), addDays(at, CASH.earlyDays + 1))[0];
  if (!payday || payday <= (heist.started || today) || payday >= heist.deadline) return null;
  const entry = entries.find((e) => e.id === `cut-${heist.id}-${payday}`);
  if (entry?.undone) return null;
  const isAuto = heist.autoCut && payday > (heist.autoSince || '');
  if (!entry && isAuto && !heist.cut) return null;
  const amount = entry?.amount ?? heist.cut;
  return { id: heist.id, name: heist.name, amount, after: ore(spendable - (entry ? 0 : amount)), on: isAuto && !entry && payday > today ? payday : null, canFund: !isAuto && !entry, payday };
}

// Which big moment to show: { kind: 'hit' | 'complete' | 'over', heist }, or null. Each once: `seen` is { hit: [ids],
// over: [ids] } of this browser. Null the first time, then what was over or hit before counts as seen.
export function momentOf({ heists, entries, seen }) {
  const hits = heists.filter((h) => !h.over && takeOf(entries, h.id) >= h.target);
  const overs = heists.filter((h) => h.over);
  if (!seen) return { moment: null, seen: { hit: [...hits, ...overs].map((h) => h.id), over: overs.map((h) => h.id) } };
  const over = overs.find((h) => !seen.over.includes(h.id));
  // One that is over doesn't need TARGET HIT any more.
  if (over) return { moment: { kind: over.over.kind, heist: over }, seen: { hit: [...new Set([...seen.hit, over.id])], over: [...seen.over, over.id] } };
  const hit = hits.find((h) => !seen.hit.includes(h.id));
  return hit ? { moment: { kind: 'hit', heist: hit }, seen: { ...seen, hit: [...seen.hit, hit.id] } } : { moment: null, seen };
}

// The line in the weekly recap: what went in from `from` until `to` (moments), and how full it was by then:
// { name, gained, percent }, or null. The heist of that week, also when it ended in it.
export function weekHeist({ heists, entries, from, to }) {
  const [first, end] = [dayOf(from), dayOf(to)];
  const heist = heists.find((h) => h.started && h.started < end && (!h.over || h.over.day >= first));
  if (!heist) return null;
  const mine = entries.filter((e) => e.heist === heist.id && e.at < to);
  const gained = ore(mine.filter((e) => e.at >= from).reduce((sum, e) => sum + takeWorth(e), 0));
  return { name: heist.name, gained, percent: Math.max(0, Math.floor((takeOf(mine, heist.id) / heist.target) * 100)) };
}
