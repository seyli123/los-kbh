// My real money, in kroner: what I can spend until payday, my savings, and what still has to be paid.
// Only sums, so it's easy to test. The script keeps a log of what changed ("My cash" in Code.gs), and
// every browser gets the same numbers from it.
import { addDays, dayOf, startOf } from './character.js';
import { CASH } from './config.js';

const SPENT = ['buy', 'fix', 'paid', 'sent', 'hit', 'inst']; // `sent` is money to a friend, and `got` money from one
const SAVED = ['cut', 'extra']; // from what I can spend to a heist, see heist.js
const daysBetween = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86400000);

// "4,820 kr", and "86.50 kr" with `exact`
export const kr = (n, { exact = false } = {}) => `${(exact ? n : Math.round(n)).toLocaleString('en-US', Number.isInteger(n) || !exact ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−')} kr`;

// What I typed: "12.500", "12,500 kr" or "86,50". 1 or 2 digits after the last sign are øre, 3 are
// thousands. Null when it isn't an amount. readAmount_ in Code.gs does the same.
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
  return once([...all.values()].sort((a, b) => a.at.localeCompare(b.at)));
}

// A monthly payment that I paid with Apple Pay or Revolut is in the log twice: as the `fix` of its day and as a purchase
// with that one as its `bill` (matchBills_ in Code.gs). The same for a hit on a loan shark that I also logged by hand, and for his instalment. The purchase counts, and the `fix` gets `by`: it takes nothing.
// Not when I undid the purchase. This is the only place that decides it, for everything that adds up.
const isLink = (entry) => entry.kind === 'buy' && !entry.undone && Boolean(entry.bill) && entry.bill !== 'no';
export function once(entries) {
  const buys = new Map(entries.filter(isLink).map((buy) => [buy.bill, buy]));
  return entries.map((entry) => {
    const buy = buys.get(entry.id);
    if (!['fix', 'hit', 'inst'].includes(entry.kind) || (entry.by === buy?.id && entry.byAmount === (entry.kind === 'inst' ? buy?.amount : undefined))) return entry;
    // The purchase of an instalment can be without the fee, which then still comes off
    return { ...entry, by: buy?.id, byAmount: entry.kind === 'inst' ? buy?.amount : undefined };
  });
}

// The paydays around today when the script doesn't tell: the demo, and a script that is too old.
export function plainPaydays(today) {
  const [year, month] = today.split('-').map(Number);
  const days = [-1, 0, 1, 2, 3].map((n) => paydayIn(year + Math.floor((month - 1 + n) / 12), ((month - 1 + n + 12) % 12) + 1));
  return days.slice(days.findLastIndex((day) => day <= today)).slice(0, 4);
}

// The 25th, or the last business day before it. paydayIn_ in Code.gs is the same, and a test
// compares them.
export function paydayIn(year, month) {
  let day = `${year}-${String(month).padStart(2, '0')}-${String(CASH.payday).padStart(2, '0')}`;
  while (isBankClosed(day)) day = addDays(day, -1);
  return day;
}

// Weekends and the Danish bank closing days, like isBankClosed_ in Code.gs.
export function isBankClosed(day) {
  if ([0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) return true;
  if (['01-01', '06-05', '12-24', '12-25', '12-26', '12-31'].includes(day.slice(5))) return true;
  // Maundy Thursday, Good Friday, Easter Monday, Ascension Day, the Friday after it, Whit Monday
  const easter = easterIn(Number(day.slice(0, 4)));
  return [-3, -2, 1, 39, 40, 50].some((n) => addDays(easter, n) === day);
}

// Easter Sunday, by the "anonymous Gregorian" method, like easter_ in Code.gs
function easterIn(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

// A payment that cleared by itself only takes something off when a receipt did it (`charge`), see Code.gs.
// What a heist's step cost was taken off by its purchase. Only `back` gives that back: I paid it from the savings, and
// a cut had taken that money off before. "Correct it" on a heist moves the difference only with `cash`: what goes out of
// the take comes back here, and the other way around.
const isSpent = (entry) => (SPENT.includes(entry.kind) && (!entry.by || entry.kind === 'inst')) || (entry.kind === 'clear' && Boolean(entry.charge));
// What it took. An instalment has the fee on top, minus what its purchase took already.
const price = (entry) => (entry.kind === 'inst' ? Math.max(0, Math.round((entry.amount + (entry.fee || 0) - (entry.byAmount || 0)) * 100) / 100) : entry.amount);
const effect = (entry) => (isSpent(entry) || SAVED.includes(entry.kind) ? -price(entry) : entry.kind === 'prep' && entry.back ? entry.amount
  : entry.kind === 'got' ? entry.amount : entry.kind === 'correction' && entry.cash ? -entry.amount : 0);
// What went out, in kroner: purchases, monthly payments and receipts, once each. Not what I put in a heist: I still have it.
export const outgoing = (entry) => (!entry.undone && isSpent(entry) ? price(entry) : 0);
// The same, only for the times that `isIn` says yes to. Revolut can change a purchase later (updateBuy_ in Code.gs): from
// then on, only the difference went out. With my balance or salary in between, the first amount was in that already.
export const outgoingIn = (entry, isIn) => (isIn(entry.at) ? outgoing(entry) : entry.undone || !isSpent(entry) ? 0
  : (entry.updates || []).filter((update) => isIn(update.at)).reduce((sum, update) => sum + update.more, 0));
// What friends sent me, in kroner, once each
export const incoming = (entry) => (!entry.undone && entry.kind === 'got' ? entry.amount : 0);
export const isReset = (entry) => ['salary', 'set'].includes(entry.kind);

// Everything the screens show, except what is free after the bills: that's in coming.js. `costs` are my monthly payments, see tidyCosts_ in Code.gs.
export function overview({ entries, costs = [], paydays }, today) {
  const active = once(entries).filter((entry) => !entry.undone);
  // The salary counts from the start of payday, also when I enter it later that day or the day after.
  // One that came early has no `from`, and counts from when I enter it.
  const start = active.findLast(isReset);
  const since = start && (start.from ? startOf(start.from) : start.at);
  const spendable = start ? active.reduce((sum, entry) => sum + (entry.at >= since ? effect(entry) : -outgoingIn(entry, (at) => at >= since)), start.amount) : null;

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
    spendable, next, last, daysLeft, salaryDue, since, paydays: days,
    isPayday: last === today && salaryDue,
    canBeEarly: !salaryDue && daysLeft <= CASH.earlyDays,
    isLow: spendable !== null && spendable <= CASH.low,
    part: Math.min(1, Math.max(0, daysLeft / Math.max(1, daysBetween(before, next)))),
    vault: active.findLast((entry) => entry.kind === 'vault')?.amount ?? null,
    // `pays` is the monthly payment that it was
    // Money to and from friends is in the same list
    purchases: active.filter((entry) => entry.kind === 'buy' || isFriend(entry)).reverse()
      .map((entry) => { const cost = isLink(entry) && costs.find((c) => entry.bill.startsWith(`fix-${c.id}-`)); return cost ? { ...entry, pays: cost.name } : entry; }),
    // Payment missions that finished by themselves since the last payday, the newest first
    cleared: active.filter((entry) => entry.kind === 'clear' && (!last || dayOf(entry.at) >= addDays(last, -CASH.earlyDays))).reverse(),
    latest: active.findLast((entry) => !entry.by) || null,
    payments: payments({ active, costs, days, next, last, today }),
  };
}

// A day in a month ("2027-02"), or its last one when it's shorter. costDay_ in Code.gs is the same.
export const dayIn = (month, day) => `${month}-${String(Math.min(day, new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate())).padStart(2, '0')}`;

// "This month's missions": what I pay myself first, then what goes by itself.
// { id, name, amount, due, isDone, isLate, isAuto, buy }. `buy` is the purchase that it was
function payments({ active, costs, days, next, last, today }) {
  const isPaid = (id) => active.some((entry) => entry.id === id);
  const mine = costs.filter((cost) => !cost.day).flatMap((cost) => days.filter((payday) => payday <= next).map((payday) => {
    const due = addDays(payday, -1);
    const id = `pay-${cost.id}-${payday}`;
    return { id, name: cost.name, amount: cost.amount, due, isDone: isPaid(id), isLate: due < today, payday };
  }).filter((p) => p.payday === next || (!p.isDone && p.due >= (cost.since || today))));
  const month = today.slice(0, 7);
  // Also the one of another month that I paid this month: the 1st, paid on the 28th
  const paidNow = active.filter((e) => isLink(e) && dayOf(e.at).startsWith(month));
  const auto = costs.filter((cost) => cost.day).flatMap((cost) => [...new Set([month, ...paidNow.filter((e) => e.bill.startsWith(`fix-${cost.id}-`)).map((e) => e.bill.slice(-7))])].map((of) => {
    const due = dayIn(of, cost.day);
    const id = `fix-${cost.id}-${of}`;
    const entry = active.find((e) => e.id === id);
    const buy = active.find((e) => isLink(e) && e.bill === id) || null;
    return { id, name: cost.name, amount: (buy || entry || cost).amount, due, isDone: Boolean(entry || buy), isLate: false, isAuto: true, isSkipped: !entry && !buy && due < today, buy };
  }));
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
  // A monthly payment that turned out to be a purchase, or not to be one after all, and a purchase with another amount
  const changed = [...current.values()].filter((entry) => ['fix', 'buy', 'hit', 'inst'].includes(entry.kind) && old.has(entry.id));
  const removed = [...old.values()].filter((entry) => !current.has(entry.id) && entry.kind !== 'salary' && now.some((e) => e.id === entry.id));
  return {
    deltas: [...added.map(worth), ...removed.map((entry) => -worth(entry)), ...changed.map((entry) => worth(entry) - worth(old.get(entry.id)))].filter(Boolean),
    salary: added.findLast((entry) => entry.kind === 'salary') || null,
  };
}

// Money from or to a friend, and who: "from Robin"
export const isFriend = (entry) => ['got', 'sent'].includes(entry.kind);
export const friendText = (entry) => `${entry.kind === 'got' ? 'from' : 'to'} ${entry.name || 'a friend'}`;

// What the last change was, next to Undo
export function nameOf(entry) {
  if (isFriend(entry)) return friendText(entry).replace(/^./, (letter) => letter.toUpperCase());
  return { salary: 'Salary', set: 'Balance', vault: 'Savings', cut: 'Heist cut', correction: 'Heist corrected', owe: 'Debt corrected' }[entry.kind]
    || (entry.kind === 'hit' ? `Hit on ${entry.name}` : entry.kind === 'inst' ? `${entry.name}’s instalment` : null)
    || entry.name || (entry.kind === 'extra' ? 'Heist' : 'Payment');
}
// For a correction, what it did to my cash when it moved some, and else what it did to the take
export const amountOf = (entry) => (entry.needsRate ? '−? kr' : entry.kind === 'inst' ? `−${kr(entry.amount + (entry.fee || 0), { exact: true })}`
  : entry.kind === 'correction' && entry.cash ? kr(-entry.amount, { exact: true })
  : entry.kind === 'got' ? `+${kr(entry.amount, { exact: true })}` : isMinus(entry) ? `−${kr(entry.amount, { exact: true })}` : kr(entry.amount, { exact: true }));
// What a purchase abroad cost there: "€12.50", "$8.40", "£3" or "500 THB". Empty in kroner. The amount is in kroner
// already, converted by the script (priced_ in Code.gs); `needsRate` is one that is still waiting for a rate.
const SIGNS = { EUR: '€', USD: '$', GBP: '£' };
export function originalOf(entry) {
  if (!entry.currency || typeof entry.original !== 'number') return '';
  const n = entry.original.toLocaleString('en-US', Number.isInteger(entry.original) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return SIGNS[entry.currency] ? `${SIGNS[entry.currency]}${n}` : `${n} ${entry.currency}`;
}
// A balance there, in whole numbers: "96 €"
const inCurrency = (n, currency) => (currency === 'DKK' ? kr(n) : `${Math.round(n).toLocaleString('en-US')} ${SIGNS[currency] || currency}`);
// "346 kr", or "96 € (≈ 718 kr)". `kr` is what the script made of it, and isn't there without a rate
export const balanceText = (b) => `${inCurrency(b.balance, b.currency)}${b.currency !== 'DKK' && typeof b.kr === 'number' ? ` (≈ ${kr(b.kr)})` : ''}`;
// Whether it's money going out, for the red
export const isMinus = (entry) => effect(entry) < 0 || entry.kind === 'clear';
