// A loan shark: a debt that I beat like a boss, see "Loan sharks" in Code.gs, which keeps him, takes his instalments and finds the
// purchases that are hits. Only sums and words here, so they're easy to test. A shark is { id, name, owed, fee, instalment, day, auto,
// extra, created, since, promises, over, cost }, and what is left is `owed` plus the corrections minus the hits in my cash.
import { addDays, dayOf } from './character.js';
import { SHARK } from './config.js';
import { dayIn, kr, paydayIn } from './money.js';

const ore = (n) => Math.round(n * 100) / 100;
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const instId = (shark, day) => `inst-${shark.id}-${day.slice(0, 7)}`;
export const hitId = (shark, payday) => `hit-${shark.id}-${payday}`;

/* ---------- What is left ---------- */

// What one entry takes off what I owe. The fee is in its own field, because it never does.
export const hitWorth = (e) => (!e.undone && ['hit', 'inst', 'buy'].includes(e.kind) ? e.amount : 0);
const ofShark = (entries, { id }) => entries.filter((e) => e.shark === id && !e.undone);
// Everything that lowered it, in order
export const hitsOf = (entries, shark) => ofShark(entries, shark).filter((e) => hitWorth(e) > 0);
// Can be below 0: a purchase can be more than the last bit. owedNow_ in Code.gs is the same, and a test compares them.
export const rawLeft = (entries, shark) => ore(ofShark(entries, shark).reduce((sum, e) => sum + (e.kind === 'owe' ? e.amount : 0) - hitWorth(e), shark.owed));
export const leftOf = (entries, shark) => Math.max(0, rawLeft(entries, shark));
export const feeOf = (shark, left) => Math.round(Math.max(0, left) * shark.fee / 100);
const instOf = (shark, left) => ({ amount: ore(Math.min(shark.instalment, Math.max(0, left))), fee: feeOf(shark, left) });

// One that was at 0 can only come back for a while: after that, the log forgets his hits.
export function isAlive(shark, entries, today) {
  if (shark.over && addDays(shark.over.day, SHARK.reopenDays) < today) return false;
  return leftOf(entries, shark) > 0;
}

/* ---------- His instalments ---------- */

const monthAfter = (month, n = 1) => { const at = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n; return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, '0')}`; };
// The days of the instalments after `since`, until `until`
export function instDays(shark, until) {
  const days = [];
  for (let month = shark.since.slice(0, 7); month <= until.slice(0, 7); month = monthAfter(month)) days.push(dayIn(month, shark.day));
  return days.filter((day) => day > shark.since && day <= until);
}
// The instalments until a day: { id, day, amount, fee, isPaid, isOpen }. `isOpen`: I still have to pay it myself, because it doesn't go by
// itself or because it failed. One without either still goes by itself.
export function instalments(shark, entries, until) {
  let left = leftOf(entries, shark);
  if (!shark.instalment && !shark.fee) return [];
  return instDays(shark, until).map((day) => {
    const id = instId(shark, day);
    const entry = entries.find((e) => e.id === id);
    const isPaid = Boolean(entry) && !entry.undone;
    const { amount, fee } = entry ? { amount: entry.amount, fee: entry.fee || 0 } : instOf(shark, left);
    if (!isPaid) left = Math.max(0, ore(left - amount));
    return { id, day, amount, fee, isPaid, isOpen: !isPaid && (entry ? true : !shark.auto) && amount > 0 };
  }).filter((inst) => inst.isPaid || inst.amount > 0 || inst.fee > 0);
}
// What still comes off before the next payday, for "Free after bills": { id, name, amount, due, isOpen }. The extra hit isn't in it.
export const instComing = (shark, entries, next) => instalments(shark, entries, addDays(next, -1)).filter((inst) => !inst.isPaid)
  .map(({ id, day, amount, fee, isOpen }) => ({ id, name: `${shark.name}’s instalment`, amount: ore(amount + fee), due: day, isOpen }));

/* ---------- Payday ---------- */

// Any hit since that payday, or since I said yes when the salary came early
function isKept(shark, entries, payday) {
  const at = shark.promises?.[payday]?.at;
  const from = at && dayOf(at) < payday ? dayOf(at) : payday;
  return ofShark(entries, shark).some((e) => ['hit', 'buy'].includes(e.kind) && dayOf(e.at) >= from);
}
// What I said yes to and didn't do yet: { payday, amount, due, isLate }
export function promised(shark, entries, today) {
  const left = leftOf(entries, shark);
  return Object.entries(shark.promises || {}).filter(([payday, p]) => p.amount > 0 && !isKept(shark, entries, payday)).sort(([a], [b]) => a.localeCompare(b)).map(([payday, { amount, at }]) => {
    const said = dayOf(at);
    const due = addDays(said > payday ? said : payday, SHARK.hitDays);
    return { payday, amount: Math.min(amount, left), due, isLate: today > due };
  });
}
// "Hit Bluefin with 800 kr?": { payday, amount }, or null. On payday and the days after it, or when the salary came early (`next` is
// then the payday after that one). Not once I've said something, or hit him already.
export function paydayAsk(shark, entries, { today, paydays, next }) {
  const left = leftOf(entries, shark);
  if (!shark.extra || !left) return null;
  const early = paydays.find((day) => day > today && day < next);
  const last = paydays.findLast((day) => day <= today);
  const payday = early || (last && daysBetween(last, today) <= SHARK.askDays ? last : null);
  if (!payday || payday < dayOf(shark.created) || shark.promises?.[payday] || isKept(shark, entries, payday)) return null;
  return { payday, amount: Math.min(shark.extra, left) };
}

/* ---------- The plan ---------- */

const MOST_HITS = 600; // 25 years
// Every hit from now until he's at 0: { hits: [{ day, amount, kind: "inst" or "extra", isFinal }], end }. `end` is null when it never gets
// there. An estimate: the fee, and what I'll really pay on payday, can be different.
export function planOf(shark, entries, today) {
  let left = leftOf(entries, shark);
  const hits = [];
  const add = (day, most, kind) => {
    const amount = ore(Math.min(most, left));
    if (amount <= 0 || hits.length >= MOST_HITS) return;
    left = ore(left - amount);
    hits.push({ day, amount, kind, isFinal: left <= 0 });
  };
  const paid = new Set(entries.filter((e) => e.kind === 'inst' && !e.undone).map((e) => e.id));
  // What should have been paid already is paid today
  for (const day of instDays(shark, today)) if (!paid.has(instId(shark, day))) add(today, shark.instalment, 'inst');
  const waiting = promised(shark, entries, today);
  for (const { amount } of waiting.filter(({ payday }) => payday <= today)) add(today, amount, 'extra');
  const canBeAsked = (payday) => payday >= dayOf(shark.created) && !shark.promises?.[payday] && !isKept(shark, entries, payday);
  for (let month = today.slice(0, 7), n = 0; left > 0 && n < MOST_HITS && (shark.instalment || shark.extra || waiting.length); month = monthAfter(month), n++) {
    const payday = paydayIn(Number(month.slice(0, 4)), Number(month.slice(5)));
    const said = shark.promises?.[payday];
    const extra = !said ? shark.extra : isKept(shark, entries, payday) ? 0 : said.amount;
    const inst = dayIn(month, shark.day);
    [
      { day: inst, most: shark.instalment, kind: 'inst', isOn: inst > today && inst > shark.since && !paid.has(instId(shark, inst)) },
      { day: payday, most: extra, kind: 'extra', isOn: payday > today || (payday === today && canBeAsked(payday)) },
    ].filter(({ isOn }) => isOn).sort((a, b) => a.day.localeCompare(b.day)).forEach(({ day, most, kind }) => add(day, most, kind));
    if (!shark.instalment && !shark.extra && !waiting.some((p) => p.payday > payday)) break;
  }
  return { hits, end: left <= 0 && hits.length ? hits.at(-1).day : null };
}
// "MARCH", or "MARCH 2028" when that isn't within a year
export function monthText(day, today) {
  if (!day) return '';
  const name = MONTHS[Number(day.slice(5, 7)) - 1].toUpperCase();
  return daysBetween(today, day) > 330 ? `${name} ${day.slice(0, 4)}` : name;
}
// What "Not this month" does to the end: { from, to } in words
export function withoutHit(shark, entries, payday, today) {
  const say = (amount) => ({ ...shark, promises: { ...shark.promises, [payday]: { amount, at: new Date().toISOString() } } });
  const before = planOf(shark.promises?.[payday]?.amount ? shark : say(shark.extra), entries, today).end;
  return { from: monthText(before, today), to: monthText(planOf(say(0), entries, today).end, today) };
}

/* ---------- Everything the board and the card show ---------- */

export function sharkNow({ shark, entries, today }) {
  const raw = rawLeft(entries, shark);
  const left = Math.max(0, raw);
  const hits = hitsOf(entries, shark);
  // What I owed at the start, as far as I know now: a correction changes it, a hit doesn't
  const total = Math.max(ore(raw + hits.reduce((sum, e) => sum + e.amount, 0)), left);
  const plan = planOf(shark, entries, today);
  const missed = instalments(shark, entries, today).filter((inst) => inst.isOpen && inst.day < today);
  return {
    shark, left, total, hits, plan, ...healthOf(left, total),
    fee: feeOf(shark, left), feeBefore: feeOf(shark, total),
    end: monthText(plan.end, today),
    // What gives me stars
    missed, late: promised(shark, entries, today).filter((p) => p.isLate), waiting: promised(shark, entries, today),
    open: instalments(shark, entries, today).filter((inst) => inst.isOpen),
    latest: entries.findLast((e) => e.shark === shark.id && !e.undone && !(e.kind === 'inst' && !e.amount)) || null,
  };
}
// His health: { percent, blocks }. Never 0 while there is something left, and never full once he's hit.
export function healthOf(left, total) {
  const part = total > 0 ? left / total : 0;
  const within = (n, most) => (left <= 0 ? 0 : left >= total ? most : Math.min(most - 1, Math.max(1, n)));
  return { percent: within(Math.round(part * 100), 100), blocks: within(Math.ceil(part * SHARK.blocks), SHARK.blocks) };
}

const ordinal = (n) => `${n}${[11, 12, 13].includes(n) ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
// "You missed 250 kr on the 26th", with the month when that isn't clear. Also for WANTED.
const missedText = (amount, day, today) => `You missed ${kr(amount, { exact: true })} on the ${ordinal(Number(day.slice(8)))}${daysBetween(day, today) > 27 ? ` of ${MONTHS[Number(day.slice(5, 7)) - 1]}` : ''}`;
const saidText = (amount) => `You said ${kr(amount, { exact: true })} on payday`;
export const whyText = ({ missed, late }, today) => [...missed.map((inst) => missedText(inst.amount, inst.day, today)), ...late.map((p) => saidText(p.amount))];
export const whyMission = ({ shark, dueDate }, today) => (shark.kind === 'hit' ? saidText(shark.amount) : missedText(shark.amount, dueDate, today));

/* ---------- The big moments ---------- */

// What a few hits did, for DIRECT HIT: `ids` are the new ones. { amount, count, before, after, total, less }
export function hitNow(shark, entries, ids) {
  const now = sharkNow({ shark, entries, today: dayOf(new Date()) });
  const mine = now.hits.filter((e) => ids.includes(e.id));
  const amount = ore(mine.reduce((sum, e) => sum + e.amount, 0));
  const before = Math.min(now.total, ore(now.left + amount));
  return { amount, count: mine.length, left: now.left, total: now.total, before: healthOf(before, now.total).blocks, after: now.blocks, percent: now.percent, less: feeOf(shark, before) - now.fee };
}

// Without the extra hits, only the instalments: what all the fees would have been. Null when there is no instalment, because then it never ends.
export function feesWithout(shark, total) {
  if (!shark.instalment || !shark.fee) return shark.fee ? null : 0;
  let sum = 0;
  for (let left = total, n = 0; left > 0 && n < 1200; left -= shark.instalment, n++) sum += feeOf(shark, left);
  return sum;
}
// DEBT FREE: { paid, months, saved }. `saved` is null when nobody can say, or when it's nothing.
export function freeNow(shark, entries) {
  const hits = hitsOf(entries, shark);
  const paid = ore(hits.reduce((sum, e) => sum + e.amount, 0));
  const last = hits.length ? dayOf(hits.at(-1).at) : dayOf(new Date());
  const fees = ofShark(entries, shark).reduce((sum, e) => sum + (e.fee || 0), 0);
  const without = feesWithout(shark, ore(rawLeft(entries, shark) + paid));
  return { paid, months: Math.max(1, Math.round(daysBetween(dayOf(shark.created), last) / 30.4)), saved: without === null || without - fees < 1 ? null : Math.round(without - fees), day: last };
}

// What I haven't seen yet: { kind: "hit" or "free", shark, ids }, or null. `seen` is { hits: [ids], free: [ids] } of this browser. Null
// the first time, then what is there counts as seen. The hits of one shark are one screen, and DEBT FREE comes after it.
export function sharkMoment({ sharks, entries, seen, today }) {
  const free = sharks.filter((shark) => !isAlive(shark, entries, today));
  const all = sharks.flatMap((shark) => hitsOf(entries, shark).map((e) => e.id));
  if (!seen) return { moment: null, seen: { hits: all, free: free.map((shark) => shark.id) } };
  // One that I undid can be paid again, with the same id
  const undone = entries.filter((e) => e.undone && seen.hits.includes(e.id)).map((e) => e.id);
  if (undone.length) seen = { ...seen, hits: seen.hits.filter((id) => !undone.includes(id)) };
  for (const shark of sharks) {
    const ids = hitsOf(entries, shark).map((e) => e.id).filter((id) => !seen.hits.includes(id));
    if (ids.length) return { moment: { kind: 'hit', shark, ids }, seen: { ...seen, hits: [...seen.hits, ...ids].slice(-200) } };
  }
  const over = free.find((shark) => !seen.free.includes(shark.id));
  if (over) return { moment: { kind: 'free', shark: over, ids: [] }, seen: { ...seen, free: [...seen.free, over.id] } };
  // Back because I undid the last hit: at 0 again, it shows again
  const alive = seen.free.filter((id) => free.some((shark) => shark.id === id) || !sharks.some((shark) => shark.id === id));
  return { moment: null, seen: alive.length === seen.free.length ? seen : { ...seen, free: alive } };
}

/* ---------- For my character and my heist ---------- */

// The days with a hit, and the days on which one was at 0: { "2027-01-25": { hit: 1, free: 1 } }, like log_ in Code.gs
export function hitDays(sharks, entries, today) {
  const days = {};
  for (const shark of sharks) {
    const mine = hitsOf(entries, shark);
    for (const e of mine) days[dayOf(e.at)] = { ...days[dayOf(e.at)], hit: 1 };
    if (isAlive(shark, entries, today)) continue;
    const day = shark.over?.day || dayOf(ofShark(entries, shark).at(-1)?.at || new Date());
    days[day] = { ...days[day], free: (days[day]?.free || 0) + 1 };
  }
  return days;
}
// A monthly payment that is an instalment too, so it isn't counted (isSharks_ in Code.gs, which says which one it is: `cost`)
export const isSharksCost = (sharks, costId, day) => sharks.some((shark) => shark.cost === costId && day > shark.since);
