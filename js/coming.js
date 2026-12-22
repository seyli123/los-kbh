// "Free after bills": what I can spend minus what still comes off it before the next payday. Only sums, so it's easy to
// test. Each payment is known by the id its entry in the log gets, so what is off already never counts again.
import { addDays, startOf } from './character.js';
import { heistNow } from './heist.js';
import { dayIn } from './money.js';
import { instComing, isSharksCost } from './shark.js';

const ore = (n) => Math.round(n * 100) / 100;
function monthsBetween(from, to) {
  const months = [];
  for (let day = `${from.slice(0, 7)}-01`; day <= to; day = addDays(`${day.slice(0, 7)}-28`, 5).slice(0, 7) + '-01') months.push(day.slice(0, 7));
  return months;
}

// What still comes, by day: [{ id, name, amount, due }]. `wallet` is what overview() in money.js gives.
export function comingUp({ wallet, entries, costs = [], heist = null, sharks = [], isPaused = false, today }) {
  const { next, paydays, payments, since } = wallet;
  // Also what I undid: the script doesn't take that again. And what I paid already with a purchase, before its day.
  const known = new Set([...entries.map((entry) => entry.id), ...entries.filter((entry) => !entry.undone && entry.bill).map((entry) => entry.bill)]);
  // The script takes these at the start of their day, so one from before my last balance or salary is in that already.
  const willBeTaken = (id, due) => due < next && !known.has(id) && startOf(due) >= since;

  // Monthly payments that go by themselves, see chargeCosts_ in Code.gs: also last month's, when it couldn't run on the day
  const auto = costs.filter((cost) => cost.day).flatMap((cost) => monthsBetween(addDays(`${today.slice(0, 7)}-01`, -1), next)
    .map((month) => ({ id: `fix-${cost.id}-${month}`, name: cost.name, amount: cost.amount, due: dayIn(month, cost.day) }))
    .filter((p) => p.due >= (cost.since || today) && willBeTaken(p.id, p.due) && !isSharksCost(sharks, cost.id, p.due)));
  // The ones I pay myself, also when they are late
  const mine = payments.filter((p) => !p.isAuto && !p.isDone && !p.isShark).map(({ id, name, amount, due }) => ({ id, name, amount, due }));
  // A loan shark's instalment with its fee, never the extra hit. `sharks` are the ones that are alive or were
  const theirs = sharks.flatMap((shark) => instComing(shark, entries, next)).filter((p) => p.isOpen || willBeTaken(p.id, p.due)).map(({ isOpen, ...p }) => p);
  return [...mine, ...auto, ...theirs, ...cuts()].sort((a, b) => a.due.localeCompare(b.due));

  // The heist's cut of this payday. By itself, see noteHeists_ in Code.gs, or one that I still have to fund.
  function cuts() {
    if (!heist || heist.over || !heist.cut || isPaused) return []; // paused while I owe a loan shark
    const { isHit, toFund } = heistNow({ heist, entries, today });
    const started = heist.started || today;
    return paydays.filter((day) => day < next && day > started && day < heist.deadline).map((due) => ({ id: `cut-${heist.id}-${due}`, name: `${heist.name}’s cut`, amount: heist.cut, due }))
      .filter((cut) => (heist.autoCut ? cut.due > (heist.autoSince || '') && willBeTaken(cut.id, cut.due)
        : cut.due === toFund || (cut.due > today && !isHit && !entries.some((entry) => entry.id === cut.id && !entry.undone))));
  }
}

// { coming, free, perDay, short }. `free` is null without a balance, or while this month's salary isn't in: what I have
// is still last month's then. `short` is how much is missing before payday, and then there is no `perDay`.
export function freeAfterBills(options) {
  const { spendable, salaryDue, daysLeft } = options.wallet;
  if (spendable === null || salaryDue) return { coming: [], free: null, perDay: null, short: 0 };
  const coming = comingUp(options);
  const free = ore(coming.reduce((sum, p) => sum - p.amount, spendable));
  return { coming, free, perDay: free < 0 ? null : Math.floor(free / Math.max(1, daysLeft)), short: free < 0 ? -free : 0 };
}
