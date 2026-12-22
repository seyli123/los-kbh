// My cash in this browser: what the script or the demo has, with my own changes on top.
import { dayOf } from './character.js';
import { freeAfterBills } from './coming.js';
import { activeOf, heistNow, paydayCut, prepId, takeOf } from './heist.js';
import { overview, withChanges } from './money.js';
import { hitDays, instalments, isAlive, isSharksCost, leftOf, paydayAsk, promised, rawLeft, sharkNow, withoutHit } from './shark.js';
import { sampleHeists, sampleMoney } from './sample-data.js';
import { isDone, isDropped } from './store.js';
import { getCached, getHeistChanges, getMine, getMoneyChanges, getSharkChanges, isLive, noteMoney, noteShark } from './sync.js';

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

export function getWallet() {
  const [entries, costs] = [getLog(), getCosts()];
  const wallet = overview({ entries, costs, paydays: isLive() ? getCached()?.money?.paydays : sampleMoney().paydays }, today());
  const sharks = getSharks();
  const alive = getAlive(sharks, entries);
  // A monthly payment that is a shark's instalment is only there once, as his
  const isTheirs = (p) => p.isAuto && isSharksCost(sharks, p.id.split('-')[1], p.due);
  wallet.payments = [...wallet.payments.filter((p) => !isTheirs(p)), ...sharks.flatMap((shark) => theirRows(shark, entries, alive.includes(shark)))];
  return { ...wallet, ...freeAfterBills({ wallet, entries, costs, heist: getHeist(), sharks: [...alive, ...sharks.filter((s) => !alive.includes(s)).map((s) => ({ ...s, instalment: 0, fee: 0 }))], isPaused: alive.length > 0, today: today() }) };
}
// This month's instalment of a loan shark, and the ones that I still have to pay
function theirRows(shark, entries, isOn) {
  const month = today().slice(0, 7);
  const end = `${month}-31`;
  return instalments(shark, entries, end).filter((inst) => (inst.isPaid || isOn) && (inst.day.startsWith(month) || (inst.isOpen && inst.day < today()))).map((inst) => ({
    id: inst.id, name: shark.name, amount: Math.round((inst.amount + inst.fee) * 100) / 100, due: inst.day, isDone: inst.isPaid, isLate: inst.isOpen && inst.day < today(), isAuto: !inst.isOpen, isShark: true,
  }));
}

// Revolut's latest balance of each currency, from its notifications: [{ currency, balance, at, kr }]. `kr` is what it is in
// kroner, and isn't there without a rate. Nothing is corrected by it, because spendable is Revolut and Danske together.
export function getRevolut() {
  const revolut = isLive() ? getCached()?.money?.revolut : sampleMoney().revolut;
  // An older script only has the one in kroner: { balance, at }
  return Array.isArray(revolut) ? revolut : typeof revolut?.balance === 'number' ? [{ ...revolut, currency: 'DKK', kr: revolut.balance }] : [];
}
// All of them together, in kroner, for "Correct it": { amount, parts }, or null
export function revolutTotal(revolut = getRevolut()) {
  const parts = revolut.filter((b) => typeof b.kr === 'number');
  return parts.length ? { amount: Math.round(parts.reduce((sum, b) => sum + b.kr, 0) * 100) / 100, parts } : null;
}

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
  // On payday also the very first one, or a heist's cut of that morning wouldn't come off it.
  note(newId(), { at: now(), kind: 'salary', amount, ...((salaryDue || last === today()) && { from: last }) });
}
export const notePaid = ({ id, amount, name }) => note(id, { at: now(), kind: 'paid', amount, name });
// Money from or to a friend, that I entered myself
export function noteFriend(kind, amount, name) { note(newId(), { at: now(), kind, amount, ...(name && { name }) }); }
// I finished a mission about paying a friend, and it still has to come off. Once: the id is the mission's.
export function noteSent({ id, amount, name }) { note(`sent-${id}`, { at: now(), kind: 'sent', amount, mission: id, ...(name && { name }) }); }
// The script is from before friends, so these wait here. See sync.js.
export const needsFriendScript = () => isLive() && !getCached()?.money?.friends && Object.values(getMoneyChanges()).some((e) => ['got', 'sent'].includes(e.kind) && !e.undone);
export function undoEntry(id) {
  const entry = getLog().find((e) => e.id === id);
  if (!entry || entry.undone) return;
  const { id: _, on: __, ...rest } = entry;
  note(id, { ...rest, undone: true });
}

// The purchases that can be a monthly payment, when only I know: [{ buy, bills: [{ id, name }] }]. The script finds them
// (billMatches_ in Code.gs); what I answered here in the meantime is gone at once.
export function getBillAsks() {
  const log = getLog();
  const isOpen = ({ id }) => !log.some((e) => !e.undone && e.bill === id) && !log.some((e) => e.id === id && e.undone);
  return ((isLive() && getCached()?.money?.asks) || [])
    .map(({ id, bills }) => ({ buy: log.find((e) => e.id === id), bills: bills.filter(isOpen) }))
    .filter(({ buy, bills }) => buy && !buy.undone && !buy.bill && !buy.shark && bills.length);
}
// `bill` is the id of the payment that this purchase was, or "no". Undo is "no" too: both count, and it isn't asked again.
export function noteBill(buyId, bill) {
  const entry = getLog().find((e) => e.id === buyId);
  if (!entry || entry.undone) return;
  const { id: _, on: __, ...rest } = entry;
  note(buyId, { ...rest, bill });
}

// The monthly payment that a mission is about: { id, name, amount }, or null
export function paymentOf(missionId) {
  const [, costId] = missionId.match(/^pay-([a-z0-9]+)-\d{4}-\d\d-\d\d$/) || [];
  const cost = getCosts().find((c) => c.id === costId);
  return cost ? { id: missionId, name: cost.name, amount: cost.amount } : null;
}

/* ---------- Heists, see heist.js ---------- */

// All of them, in the order I made them, with my own changes on top. What the script keeps itself stays.
export function getHeists() {
  if (!isLive()) return sampleHeists();
  const all = new Map((getCached()?.heists || []).map((heist) => [heist.id, heist]));
  for (const [id, change] of Object.entries(getHeistChanges())) {
    if (change.gone) { all.delete(id); continue; }
    const { started, over, autoSince } = all.get(id) || {};
    if (!over) all.set(id, { ...change, id, started, autoSince: autoSince || today() });
  }
  return [...all.values()].sort((a, b) => String(a.created).localeCompare(String(b.created)));
}
export const getHeist = () => activeOf(getHeists());
export const getTake = (id) => takeOf(getLog(), id);
const isStepDone = (id) => isDone(id) && !isDropped(id);
// The active heist with everything the board shows: { heist, take, percent, … }, or null
export function getHeistNow() {
  const heist = getHeist();
  return heist && { heist, ...heistNow({ heist, entries: getLog(), today: today(), isDone: isStepDone, pausedSince: pausedSince() }) };
}
// The script is from before heists, so what I change waits here.
export const needsHeistScript = () => isLive() && Boolean(getCached()) && !Array.isArray(getCached().heists);

export const cutOnPayday = (salary) => (pausedSince() ? null : paydayCut({ heist: getHeist(), entries: getLog(), salary, spendable: getWallet().spendable, today: today() }));
export function fundHeist(payday, amount) { const { id } = getHeist(); note(`cut-${id}-${payday}`, { at: now(), kind: 'cut', amount, heist: id }); }
export function addToTake(amount, name) { note(newId(), { at: now(), kind: 'extra', amount, name, heist: getHeist().id }); }
// "Correct it": how much more or less the take becomes. With `cash` that comes off what I can spend, or goes back to it.
export const takeDifference = (amount) => Math.round((amount - getTake(getHeist().id)) * 100) / 100;
export function correctTake(difference, { cash = false } = {}) {
  if (difference) note(newId(), { at: now(), kind: 'correction', amount: difference, heist: getHeist().id, ...(cash && { cash: true }) });
}
// A correction that moved cash waits here, because the script is from before those. See sync.js.
export const needsCorrectionScript = () => isLive() && !getCached()?.money?.movesCash && Object.values(getMoneyChanges()).some((e) => e.cash && !e.undone);

// The step that a mission is, of the active heist, or null
export const stepOf = (missionId) => getHeistNow()?.steps.find((step) => step.mission === missionId) || null;
// Finished by hand, so what it cost is what I guessed. A purchase or a receipt knows better, see putPrep_ in Code.gs.
export function notePrep(step) {
  if (!step.estimate) return;
  note(prepId(step.mission), { at: now(), kind: 'prep', amount: step.estimate, name: step.title, heist: getHeist().id, mission: step.mission, ...(step.pocket && { pocket: true }) });
}

/* ---------- Loan sharks, see shark.js ---------- */

// All of them, in the order I made them, with my own changes on top. What the script keeps itself stays.
export function getSharks() {
  if (!isLive()) return [];
  const all = new Map((getCached()?.sharks || []).map((shark) => [shark.id, shark]));
  for (const [id, change] of Object.entries(getSharkChanges())) {
    if (change.gone) { all.delete(id); continue; }
    const saved = all.get(id);
    all.set(id, { ...change, id, owed: saved?.owed ?? change.owed, since: saved?.day === change.day ? saved.since : today(), over: saved?.over, cost: saved?.cost });
  }
  return [...all.values()].sort((a, b) => String(a.created).localeCompare(String(b.created)));
}
export const getAlive = (sharks = getSharks(), entries = getLog()) => sharks.filter((shark) => isAlive(shark, entries, today()));
export const getShark = (id) => getSharks().find((shark) => shark.id === id) || null;
export const getSharkNow = (id) => { const shark = getShark(id); return shark && sharkNow({ shark, entries: getLog(), today: today() }); };
export const getSharkNows = () => getAlive().map((shark) => sharkNow({ shark, entries: getLog(), today: today() }));
export const getHitDays = () => hitDays(getSharks(), getLog(), today());
// While one is alive, my heist waits: since the first of them, or null
export const pausedSince = () => getAlive().map((shark) => dayOf(shark.created)).sort()[0] || null;
// The script is from before loan sharks, so what I change waits here.
export const needsSharkScript = () => isLive() && Boolean(getCached()) && !Array.isArray(getCached().sharks);

const BILL_KR = 1; // like in Code.gs
// A hit, today. The last one is never more than what is left. One that I missed goes first: the same amount, with or without the
// fee, or more than that, pays his instalment. Returns the id of the entry.
export function hitShark(id, amount) {
  const shark = getShark(id);
  const [open] = instalments(shark, getLog(), today()).filter((inst) => inst.isOpen);
  if (open && (Math.abs(amount - open.amount) <= BILL_KR || amount >= open.amount + open.fee - BILL_KR)) return payInst(shark, open, amount);
  const { left } = getSharkNow(id);
  const entry = newId();
  note(entry, { at: now(), kind: 'hit', amount: Math.min(amount, left), name: shark.name, shark: id });
  return entry;
}
// His instalment, that didn't go by itself. What I paid on top of it lowers the debt too.
function payInst(shark, { id, amount, fee }, paid = 0) {
  const more = paid > amount + fee + BILL_KR ? Math.min(Math.round((paid - fee) * 100) / 100, leftOf(getLog(), shark)) : amount;
  note(id, { at: now(), kind: 'inst', amount: more, fee, name: shark.name, shark: shark.id });
  return id;
}
// The one of a mission or a row: "inst-<shark>-<month>"
export function payInstalment(id) {
  const shark = getShark(id.split('-')[1]);
  const inst = shark && instalments(shark, getLog(), `${id.slice(-7)}-31`).find((i) => i.id === id);
  return inst && !inst.isPaid ? payInst(shark, inst) : null;
}
// What I said yes to on payday, and did: "hit-<shark>-<payday>"
export function payPromise(mission) {
  const shark = getShark(mission.shark.id);
  const left = shark && leftOf(getLog(), shark);
  if (!left) return null;
  note(mission.id, { at: now(), kind: 'hit', amount: Math.min(mission.shark.amount, left), name: shark.name, shark: shark.id });
  return mission.id;
}
// A hit, his instalment or a purchase. Two that are one payment go together, so both the money and his health come back. An
// instalment that went by itself stays when only its purchase turns out to be wrong.
export function undoHit(id) {
  const log = getLog();
  const entry = log.find((e) => e.id === id);
  if (!entry || entry.undone) return [];
  const twin = entry.kind === 'buy' ? log.find((e) => e.id === entry.bill && !e.undone && (e.kind === 'hit' || (e.kind === 'inst' && e.via === 'purchase')))
    : log.find((e) => e.kind === 'buy' && !e.undone && e.bill === id);
  const ids = [id, ...(twin ? [twin.id] : [])];
  ids.forEach(undoEntry);
  return ids;
}
export const isHit = (entry) => Boolean(entry.shark) || (entry.kind === 'buy' && /^(inst|hit|money)-/.test(entry.bill || ''));

// "What do I owe now?": only the number changes, not my cash
export function correctOwed(id, amount) {
  const shark = getShark(id);
  const difference = shark && Math.round((amount - rawLeft(getLog(), shark)) * 100) / 100;
  if (difference) note(newId(), { at: now(), kind: 'owe', amount: difference, name: shark.name, shark: id });
}

// The question of this payday, for the first shark that has one: { shark, payday, amount }, or null
export function getPaydayAsk() {
  const { paydays, next, spendable } = getWallet();
  if (spendable === null) return null;
  for (const shark of getAlive()) {
    const ask = paydayAsk(shark, getLog(), { today: today(), paydays, next });
    if (ask) return { shark, ...ask };
  }
  return null;
}
// What I answered: an amount, or 0 for "Not this month". Returns what that does to the end: { from, to }
export function sayOnPayday(id, payday, amount) {
  const shark = getShark(id);
  const moved = withoutHit(shark, getLog(), payday, today());
  noteShark(id, { ...shark, promises: { ...shark.promises, [payday]: { amount, at: now() } } });
  return moved;
}
// A mission about him that is settled, before the script knows: I said "Not this month", or hit him in another way
export function isMoot(m) {
  if (!m.shark || isDone(m.id)) return false;
  const shark = getShark(m.shark.id);
  if (!shark) return true;
  return m.shark.kind === 'hit' ? !promised(shark, getLog(), today()).some((p) => p.payday === m.shark.payday && p.amount > 0) : getLog().some((e) => e.id === m.id && !e.undone);
}
