// My real money, in kroner: what I can spend until payday, my savings, and what still has to be paid.
// Only sums, so it's easy to test. The script keeps a log of what changed ("My cash" in Code.gs), and
// every browser gets the same numbers from it.
import { addDays, dayOf, startOf } from './character.js';
import { CASH } from './config.js';

const SPENT = ['buy', 'fix', 'paid'];
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);

// "4,820 kr", and "86.50 kr" with `exact`
export const kr = (n, { exact = false } = {}) => `${(exact ? n : Math.round(n)).toLocaleString('en-US', Number.isInteger(n) || !exact ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−')} kr`;

// What I typed: "12.500", "12,500 kr" or "86,50". 1 or 2 digits after the last sign are øre, 3 are
// thousands. Null when it isn't an amount. kroner_ in Code.gs does the same.
export function amountFrom(text) {
  const [, number] = String(text).replace(/\s|kr\.?|dkk/gi, '').match(/^(\d+(?:[.,]\d+)*)$/) || [];
  if (!number) return null;
  const [, whole, part] = number.match(/^(.*?)(?:[.,](\d{1,2}))?$/);
  const amount = Number(`${whole.replace(/[.,]/g, '')}.${part || 0}`);
  return amount < 1e8 ? amount : null;
}

// The script's log with my own changes on top, which can still be on their way: { id: entry }
export function withChanges(entries, changes) {
  const all = new Map(entries.map((entry) => [entry.id, entry]));
  for (const [id, entry] of Object.entries(changes)) all.set(id, { ...entry, id });
  return [...all.values()].sort((a, b) => a.at.localeCompare(b.at));
}

// The paydays around today when the script doesn't tell. It also knows the holidays.
export function plainPaydays(today) {
  const [year, month] = today.split('-').map(Number);
  const days = [-1, 0, 1, 2, 3].map((n) => {
    const day = new Date(Date.UTC(year, month - 1 + n, CASH.payday, 12));
    while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() - 1);
    return day.toISOString().slice(0, 10);
  });
  return days.slice(days.findLastIndex((day) => day <= today)).slice(0, 4);
}

const effect = (entry) => (SPENT.includes(entry.kind) ? -entry.amount : 0);
export const isReset = (entry) => ['salary', 'set'].includes(entry.kind);

// Everything the screens show. `costs` are my monthly payments, see tidyCosts_ in Code.gs.
export function overview({ entries, costs = [], paydays }, today) {
  const active = entries.filter((entry) => !entry.undone);
  // The salary counts from the start of payday, also when I enter it later that day or the day after.
  // One that came early has no `from`, and counts from when I enter it.
  const start = active.findLast(isReset);
  const since = start && (start.from ? startOf(start.from) : start.at);
  const spendable = start ? active.filter((entry) => entry.at >= since).reduce((sum, entry) => sum + effect(entry), start.amount) : null;

  const days = paydays?.some((day) => day > today) ? paydays : plainPaydays(today);
  const has = (payday) => active.some((entry) => entry.kind === 'salary' && (entry.from || dayOf(entry.at)) >= addDays(payday, -CASH.earlyDays));
  const last = days.findLast((day) => day <= today) || null;
  // After a salary that came early, it's about the month after that.
  const next = days.find((day) => day > today && !has(day)) || days.at(-1);
  const before = days[days.indexOf(next) - 1] || addDays(next, -30);
  const daysLeft = daysBetween(today, next);
  // Not in the month I began, because then I told what was on my account.
  const salaryDue = Boolean(last) && !has(last) && active.some((entry) => isReset(entry) && dayOf(entry.at) < last);

  return {
    spendable, next, last, daysLeft, salaryDue,
    isPayday: last === today && salaryDue,
    canBeEarly: !salaryDue && daysLeft <= CASH.earlyDays,
    isLow: spendable !== null && spendable <= CASH.low,
    part: Math.min(1, Math.max(0, daysLeft / Math.max(1, daysBetween(before, next)))),
    perDay: spendable === null ? null : Math.max(0, Math.floor(spendable / Math.max(1, daysLeft))),
    vault: active.findLast((entry) => entry.kind === 'vault')?.amount ?? null,
    purchases: active.filter((entry) => entry.kind === 'buy').reverse(),
    latest: active.at(-1) || null,
    payments: payments({ active, costs, days, next, last, today }),
  };
}

// "This month's missions": what I pay myself first, then what goes by itself.
// { id, name, amount, due, isDone, isLate, isAuto }
function payments({ active, costs, days, next, last, today }) {
  const isPaid = (id) => active.some((entry) => entry.id === id);
  const mine = costs.filter((cost) => !cost.day).flatMap((cost) => days.filter((payday) => payday <= next).map((payday) => {
    const due = addDays(payday, -1);
    const id = `pay-${cost.id}-${payday}`;
    return { id, name: cost.name, amount: cost.amount, due, isDone: isPaid(id), isLate: due < today, payday };
  }).filter((p) => p.payday === next || (!p.isDone && p.due >= (cost.since || today))));
  const month = today.slice(0, 7);
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const auto = costs.filter((cost) => cost.day).map((cost) => {
    const due = `${month}-${String(Math.min(cost.day, lastDay)).padStart(2, '0')}`;
    const id = `fix-${cost.id}-${month}`;
    const entry = active.find((e) => e.id === id);
    return { id, name: cost.name, amount: entry?.amount ?? cost.amount, due, isDone: Boolean(entry), isLate: false, isAuto: true, isSkipped: !entry && due < today };
  });
  const byDay = (a, b) => a.due.localeCompare(b.due);
  return [...mine.sort(byDay), ...auto.sort(byDay)];
}

// What changed between two logs, for the numbers that rise from the cash: { deltas, salary }. Not for
// `set`, which only corrects the number.
export function changesBetween(before, now) {
  const on = (entries) => new Map(entries.filter((entry) => !entry.undone).map((entry) => [entry.id, entry]));
  const [old, current] = [on(before), on(now)];
  const worth = (entry) => (entry.kind === 'salary' ? entry.amount : effect(entry));
  const added = [...current.values()].filter((entry) => !old.has(entry.id));
  const removed = [...old.values()].filter((entry) => !current.has(entry.id) && entry.kind !== 'salary' && now.some((e) => e.id === entry.id));
  return {
    deltas: [...added.map(worth), ...removed.map((entry) => -worth(entry))].filter(Boolean),
    salary: added.findLast((entry) => entry.kind === 'salary') || null,
  };
}

// What the last change was, next to Undo
export function nameOf(entry) {
  return { salary: 'Salary', set: 'Balance', vault: 'Savings' }[entry.kind] || entry.name;
}
export const amountOf = (entry) => (effect(entry) ? `−${kr(entry.amount, { exact: true })}` : kr(entry.amount, { exact: true }));
