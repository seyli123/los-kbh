// My cash in this browser: what the script or the demo has, with my own changes on top.
import { dayOf } from './character.js';
import { overview, withChanges } from './money.js';
import { sampleMoney } from './sample-data.js';
import { getCached, getMine, getMoneyChanges, isLive, noteMoney } from './sync.js';

const today = () => dayOf(new Date());

function costsFrom(text) {
  try { const costs = JSON.parse(text); return Array.isArray(costs) ? costs : []; } catch { return []; }
}
export const getCosts = () => (isLive() ? costsFrom(getMine('costs')) : sampleMoney().costs);

// The whole log, also what was undone
export function getLog() {
  if (isLive()) return withChanges(getCached()?.money?.entries || [], getMoneyChanges());
  // Tomorrow's demo starts again.
  const changes = Object.entries(getMoneyChanges()).filter(([, entry]) => entry.on === today());
  return withChanges(sampleMoney().entries, Object.fromEntries(changes));
}

export const getWallet = () => overview({
  entries: getLog(), costs: getCosts(), paydays: isLive() ? getCached()?.money?.paydays : sampleMoney().paydays,
}, today());

// Revolut's balance from its last notification: { balance, at }, or null. Only to compare: spendable is
// Revolut and Danske together, so nothing is corrected by it.
export const getRevolut = () => (isLive() ? getCached()?.money?.revolut : sampleMoney().revolut) || null;

// The script is from before all this, so nothing is saved there yet.
export const needsNewScript = () => isLive() && Boolean(getCached()) && !getCached().money;

const note = (id, entry) => noteMoney(id, { ...entry, ...(!isLive() && { on: today() }) });
const now = () => new Date().toISOString();
const newId = () => `money-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(36).padStart(2, '0')).join('')}`;

export function setBalance(amount) { note(newId(), { at: now(), kind: 'set', amount }); }
export function setVault(amount) { note(newId(), { at: now(), kind: 'vault', amount }); }
// For the payday that has been, or the one that's coming when it's early.
export function addSalary(amount) {
  const { salaryDue, last } = getWallet();
  note(newId(), { at: now(), kind: 'salary', amount, ...(salaryDue && { from: last }) });
}
export const notePaid = ({ id, amount, name }) => note(id, { at: now(), kind: 'paid', amount, name });
export function undoEntry(id) {
  const entry = getLog().find((e) => e.id === id);
  if (!entry || entry.undone) return;
  const { id: _, on: __, ...rest } = entry;
  note(id, { ...rest, undone: true });
}

// The monthly payment that a mission is about: { id, name, amount }, or null
export function paymentOf(missionId) {
  const [, costId] = missionId.match(/^pay-([a-z0-9]+)-\d{4}-\d\d-\d\d$/) || [];
  const cost = getCosts().find((c) => c.id === costId);
  return cost ? { id: missionId, name: cost.name, amount: cost.amount } : null;
}
