// The connection to my Apps Script: its address and key, fetching missions,
// keeping the game the same in every browser, and the last result. Everything is kept
// in this browser's localStorage too.
import { startOf } from './character.js';
import { forgetFriendAsks } from './friends.js';
import { stepMission } from './heist.js';
import { forgetPlaces } from './places.js';
import { read, remove, write } from './storage.js';
import { liveDone, updateLiveGame } from './store.js';
import { forgetWays } from './ways.js';

const SETTINGS_KEY = 'missions.settings.v1';
const CACHE_KEY = 'missions.cache.v1';
// My home address, my office address, my character's name and my monthly payments (as JSON). Like the
// key, they are only in this browser and in my script: { address, unsent }, also for the others.
const MINE = { home: 'missions.home.v1', office: 'missions.office.v1', name: 'missions.name.v1', job: 'missions.job.v1', costs: 'missions.costs.v1' };
// Changes of my cash: { id: entry }. They wait here until the script has answered. In the demo they stay.
const MONEY_KEYS = { demo: 'missions.money.demo.v1', live: 'missions.money.v1' };
const SLEPT_KEYS = { demo: 'missions.slept.demo.v1', live: 'missions.slept.v1' };
// What I decided about invites: { id: { status, at, before, unsent } }. They wait here until the script has
// answered with `invites`. In the demo they stay.
const DECISION_KEYS = { demo: 'missions.invites.demo.v1', live: 'missions.invites.v1' };
// Heists that I changed in the settings: { id: the whole heist, or { gone: true } }. They wait here until the script has
// answered with `heists`.
const HEIST_KEY = 'missions.heists.v1';
// Loan sharks that I changed, or said something about on payday: the same.
const SHARK_KEY = 'missions.sharks.v1';
// Missions I made of a place on the map: { id: { title, date, time, name, address, area, lat, lng, category } }. They wait here
// until the script has answered with `made`. In the demo they stay.
const MADE_KEYS = { demo: 'missions.made.demo.v1', live: 'missions.made.v1' };
const UNSENT_KEY = 'missions.unsent.v2';
const SEND_AT_ONCE = 40; // ids, to keep the address short
const MONEY_AT_ONCE = 10;
const INVITES_AT_ONCE = 20; // like INVITES_AT_ONCE in Code.gs
const IMAGE_TIMEOUT = 120000; // they can be 15 MB
const FETCH_TIMEOUT = 30000; // a sleeping Apps Script can take a while to wake up
const ADDRESS = /^https:\/\/script\.google\.com\/(?:macros(?:\/u\/\d+)?|a\/macros\/[\w.-]+|a\/[\w.-]+\/macros)\/s\/[\w-]+\/exec$/;

// { mode: 'demo' | 'live', url, key }, or null before the first run.
export const getSettings = () => read(SETTINGS_KEY);
export const isLive = () => getSettings()?.mode === 'live';

export function useDemo() {
  write(SETTINGS_KEY, { ...getSettings(), mode: 'demo' });
}

export function forget() {
  write(SETTINGS_KEY, { mode: 'demo' });
  remove(CACHE_KEY);
  remove(UNSENT_KEY);
  Object.values(MINE).forEach(remove);
  remove(SLEPT_KEYS.live);
  remove(MONEY_KEYS.live);
  remove(DECISION_KEYS.live);
  remove(HEIST_KEY);
  remove(SHARK_KEY);
  remove(MADE_KEYS.live);
  forgetPlaces();
  forgetWays();
  forgetFriendAsks();
}

// Takes what I typed or pasted. The address may already have ?key=... on it.
export function parseConnection(address, key) {
  let url;
  try { url = new URL(address.trim()); } catch { throw new SyncError('address'); }
  // The key field can still have my old key in it, so the one I just pasted goes first.
  const finalKey = url.searchParams.get('key')?.trim() || key.trim();
  const base = url.origin + url.pathname;
  // Only Google's address, because this gets my key and my addresses.
  if (!ADDRESS.test(base)) throw new SyncError('address');
  if (!finalKey) throw new SyncError('no-key');
  return { url: base, key: finalKey };
}

// Saves the connection only if it works. `mine` has what I changed of my addresses and my name.
export async function connect(connection, mine = {}) {
  const result = await request(connection);
  const isSameGame = isLive() && getSettings().url === connection.url; // only a new key
  write(SETTINGS_KEY, { mode: 'live', ...connection });
  keep(result);
  if (!isSameGame) remove(UNSENT_KEY); // tell this script everything, see getUnsent
  for (const name of Object.keys(MINE)) {
    if (mine[name] !== undefined) setMine(name, mine[name]);
    else if (getMine(name) && !result[name]) setMine(name, getMine(name)); // a new script doesn't know it yet
  }
  // Get the game right away. If that fails, the next sync does it.
  try { await sync(); } catch (error) { console.warn('Connected, but could not load the game yet', error); }
}

// { at, missions, upcoming, invites, trips, log, shifts, money, heists, sharks, made, weeks, boss, oldKey } from the last sync, or null.
// oldKey is the last day that my key works, when I have made a new one. `invites`, `heists`, `sharks` and `made` are null from a script without them.
export const getCached = () => read(CACHE_KEY);
const keep = ({ missions, upcoming, invites, trips, log, shifts, money, heists, sharks, made, weeks, boss, oldKey }) => write(CACHE_KEY, {
  at: Date.now(), missions, upcoming: upcoming || [], invites: Array.isArray(invites) ? invites : null, trips: trips || [], log: log || null, shifts: shifts || null, money: money || null,
  heists: Array.isArray(heists) ? heists : null, sharks: Array.isArray(sharks) ? sharks : null, made: Array.isArray(made) ? made : null, weeks: weeks || null, boss: boss || null,
  oldKey: /^\d{4}-\d\d-\d\d$/.test(oldKey) ? oldKey : null,
});

// `name` is a key of MINE.
export const getMine = (name) => read(MINE[name])?.address || '';
export const setMine = (name, text) => write(MINE[name], { address: text, unsent: true });
export const getHome = () => getMine('home');
export const setHome = (address) => setMine('home', address);

// What I tapped for last night, when Apple Health didn't know, or what the safehouse recorded: { day, hours,
// from, unsent }. `from` is "rec" for a recorded night, which the script keeps over Health and a tap, or "tap".
const sleptKey = () => SLEPT_KEYS[isLive() ? 'live' : 'demo'];
export const getSlept = () => read(sleptKey());
export const setSlept = (day, hours, from = 'tap') => write(sleptKey(), { day, hours, from, unsent: true });

// What I changed of my cash here, see wallet.js: { id: { at, kind, amount, name, from, undone } }
const moneyKey = () => MONEY_KEYS[isLive() ? 'live' : 'demo'];
export const getMoneyChanges = () => read(moneyKey()) || {};
export const noteMoney = (id, entry) => write(moneyKey(), { ...getMoneyChanges(), [id]: entry });

// My heists as I changed them here, see wallet.js
export const getHeistChanges = () => (isLive() && read(HEIST_KEY)) || {};
export const noteHeist = (id, heist) => write(HEIST_KEY, { ...getHeistChanges(), [id]: heist });

export const getSharkChanges = () => (isLive() && read(SHARK_KEY)) || {};
export const noteShark = (id, shark) => write(SHARK_KEY, { ...getSharkChanges(), [id]: shark });

// What I made on the map here, see made.js
const madeKey = () => MADE_KEYS[isLive() ? 'live' : 'demo'];
export const getMade = () => read(madeKey()) || {};
export const setMade = (made) => write(madeKey(), made);

// What I decided about invites here, see invites.js
const decisionKey = () => DECISION_KEYS[isLive() ? 'live' : 'demo'];
export const getDecisions = () => read(decisionKey()) || {};
export const setDecisions = (decisions) => write(decisionKey(), decisions);

// Sends what I finished, and gets the missions and the game: my cash, and what is finished
// on today's list. Safari and the home screen app each have their own storage, so without
// the script they would be two different games.
// A script from before the character doesn't understand everything. What it can't take waits here
// until the new one answers with a `log`, so the order of updating doesn't matter.
export async function sync() {
  const { url, key } = getSettings();
  let knowsAll = Boolean(getCached()?.log);
  let knowsMade = Array.isArray(getCached()?.made);
  const told = new Set();
  const toTell = () => Object.entries(getUnsent())
    .filter(([id, change]) => (knowsMade || !isMade(id)) && (knowsAll || (!isExtra(id) && !told.has(`${id} ${change}`))));
  let result;
  let mineWaits;
  let moneyWaits;
  let invitesWait;
  let heistsWait;
  let sharksWait;
  let madeWaits;
  // An older script would forget what I put in a heist, so that waits for the new one too.
  let knowsHeists = Array.isArray(getCached()?.heists);
  // And one from before "Put it back in spendable?" would only correct the take, and my cash would be wrong again.
  let movesCash = Boolean(getCached()?.money?.movesCash);
  // Which monthly payment a purchase was. One from before that would forget the answer.
  let asksBills = Array.isArray(getCached()?.money?.asks);
  // Money from and to friends. One from before that would forget it.
  let knowsFriends = Boolean(getCached()?.money?.friends);
  // And what I paid a loan shark. The shark goes first, or the script wouldn't know whose hit it is.
  let knowsSharks = Array.isArray(getCached()?.sharks);
  const isNewShark = (id) => !(getCached()?.sharks || []).some((s) => s.id === id);
  const canTake = ([, entry]) => (!entry.shark || (knowsSharks && !isNewShark(entry.shark))) && (!['got', 'sent'].includes(entry.kind) || knowsFriends) && (!entry.heist || knowsHeists) && (!entry.cash || movesCash) && (!entry.bill || entry.undone || asksBills);
  do {
    const sending = toTell().slice(0, SEND_AT_ONCE);
    const mine = Object.keys(MINE).map((name) => [name, read(MINE[name])]);
    const slept = read(SLEPT_KEYS.live);
    const extra = Object.fromEntries(mine.filter(([, saved]) => saved?.unsent).map(([name, saved]) => [name, saved.address]));
    // An older script reads &sleep= as a tap, and doesn't know &sleepBy=
    if (slept?.unsent) Object.assign(extra, { sleep: `${slept.day}.${slept.hours}` }, slept.from === 'rec' && { sleepBy: 'rec' });
    const money = Object.entries(read(MONEY_KEYS.live) || {}).filter(canTake).slice(0, MONEY_AT_ONCE);
    if (money.length) extra.money = JSON.stringify(money.map(([id, entry]) => ({ ...entry, id })));
    const decisions = Object.entries(read(DECISION_KEYS.live) || {}).filter(([, d]) => d.unsent).slice(0, INVITES_AT_ONCE);
    if (decisions.length) extra.invite = decisions.map(([id, d]) => `${id}.${d.status}.${Math.floor(Date.parse(d.at) / 1000)}`).join(',');
    const [heist] = Object.entries(read(HEIST_KEY) || {}); // one at a time, to keep the address short
    if (heist) extra.heist = JSON.stringify({ ...heist[1], id: heist[0] });
    const [shark] = Object.entries(read(SHARK_KEY) || {});
    if (shark) extra.shark = JSON.stringify({ ...shark[1], id: shark[0] });
    const [made] = Object.entries(read(MADE_KEYS.live) || {});
    if (made) extra.make = JSON.stringify({ ...made[1], id: made[0] });
    result = await request({ url, key }, sending.map(([id, change]) => [id, knowsAll ? change : withoutKind(change)]), extra);
    const now = getSettings();
    if (now.url !== url || now.key !== key) return null; // reconnected in the meantime
    keep(result);
    mineWaits = false;
    for (const [name, before] of mine) {
      if (typeof result[name] !== 'string') continue; // an older script doesn't know it
      // Another browser can have changed it. Not if I changed it here during this request.
      if (JSON.stringify(read(MINE[name])) === JSON.stringify(before)) write(MINE[name], { address: result[name] });
      mineWaits ||= Boolean(read(MINE[name])?.unsent);
    }
    if (result.log && slept?.unsent && JSON.stringify(read(SLEPT_KEYS.live)) === JSON.stringify(slept)) write(SLEPT_KEYS.live, { ...slept, unsent: false });
    heistsWait = false;
    knowsHeists = Array.isArray(result.heists);
    if (knowsHeists) {
      const waiting = read(HEIST_KEY) || {};
      if (heist && JSON.stringify(waiting[heist[0]]) === JSON.stringify(heist[1])) delete waiting[heist[0]];
      write(HEIST_KEY, waiting);
      heistsWait = Object.keys(waiting).length > 0;
    }
    sharksWait = false;
    knowsSharks = Array.isArray(result.sharks);
    if (knowsSharks) {
      const waiting = read(SHARK_KEY) || {};
      if (shark && JSON.stringify(waiting[shark[0]]) === JSON.stringify(shark[1])) delete waiting[shark[0]];
      write(SHARK_KEY, waiting);
      sharksWait = Object.keys(waiting).length > 0;
    }
    madeWaits = false;
    knowsMade = Array.isArray(result.made);
    if (knowsMade) {
      const { [made?.[0]]: sent, ...waiting } = read(MADE_KEYS.live) || {};
      write(MADE_KEYS.live, waiting);
      madeWaits = Object.keys(waiting).length > 0;
    }
    // An older script doesn't know about my cash. Then the changes wait for the new one.
    if (result.money) {
      movesCash = Boolean(result.money.movesCash);
      asksBills = Array.isArray(result.money.asks);
      knowsFriends = Boolean(result.money.friends);
      const waiting = read(MONEY_KEYS.live) || {};
      for (const [id, entry] of money) if (JSON.stringify(waiting[id]) === JSON.stringify(entry)) delete waiting[id];
      write(MONEY_KEYS.live, waiting);
      moneyWaits = Object.entries(waiting).some(canTake);
    }
    // The answer has what I decided now, so those are done here. An older script has no invites: they wait.
    invitesWait = false;
    if (Array.isArray(result.invites)) {
      const waiting = read(DECISION_KEYS.live) || {};
      for (const [id, d] of decisions) if (JSON.stringify(waiting[id]) === JSON.stringify(d)) delete waiting[id];
      write(DECISION_KEYS.live, waiting);
      invitesWait = Object.values(waiting).some((d) => d.unsent);
    }
    // An older version of the script has no game. Then the changes wait for the new one.
    if (!Number.isFinite(result.cash)) return result;
    const understood = (id, change) => (knowsAll && result.log) || (!isExtra(id) && change === withoutKind(change));
    const left = getUnsent();
    for (const [id, change] of sending) {
      if (left[id] === change && understood(id, change)) delete left[id]; // not if I changed it meanwhile
      told.add(`${id} ${change}`);
    }
    write(UNSENT_KEY, left);
    knowsAll = Boolean(result.log);
  } while (mineWaits || moneyWaits || invitesWait || heistsWait || sharksWait || madeWaits || toTell().length);
  // Everything is sent, so the script's game is complete, except for what an older one can't take.
  const held = Object.entries(getUnsent()).filter(([id, change]) => isExtra(id) && change).reduce((sum, [id]) => sum + (liveDone()[id]?.reward || 0), 0);
  const known = [...result.missions, ...(result.upcoming || []).filter((m) => /^(pay|inst|hit)-/.test(m.id))].flatMap((m) => [m.id, ...(m.aliases || [])]);
  const steps = (result.heists || []).flatMap((h) => h.steps.map((step) => stepMission(h, step))); // also those of a later day
  updateLiveGame({ cash: result.cash + held, done: result.done, since: result.log && startOf(result.log.date) }, [...known, ...steps]);
  return result;
}
const isExtra = (id) => /^(gym|meal)-/.test(id); // from the quick buttons
const isMade = (id) => id.startsWith('made-');
const withoutKind = (change) => change.split('.').slice(0, 2).join('.');

// Changes wait here until the script has answered: { id: "350.1765500000" }, which is the
// reward and the time in seconds, { id: "300.1765500000.gym" } when it counts for my character,
// { id: "drop.1765500000" } when I dropped it, or { id: "" } when I undid it.
function getUnsent() {
  // The first time, the script needs to hear everything that was finished in this browser.
  return read(UNSENT_KEY) || Object.fromEntries(Object.entries(liveDone()).map(([id, done]) => [id, describe(done)]));
}
const describe = (done) => (done
  ? [done.dropped ? 'drop' : done.reward, Math.floor(Date.parse(done.at) / 1000), done.kind].filter((part) => part !== undefined).join('.')
  : '');

// Call this after finishing, dropping or undoing a mission, and then sync().
export function noteChange(id) {
  write(UNSENT_KEY, { ...getUnsent(), [id]: describe(liveDone()[id]) });
}

export class SyncError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// `extra` has my addresses, my name, my cash and how long I slept, if those changed.
async function request(connection, changes = [], extra = {}) {
  const done = changes.filter(([, change]) => change).map(([id, change]) => `${id}.${change}`);
  const undone = changes.filter(([, change]) => !change).map(([id]) => id);
  const result = await ask(connection, {
    ...(done.length && { done: done.join(',') }), ...(undone.length && { undone: undone.join(',') }), ...extra,
  });
  if (!Array.isArray(result.missions)) throw new SyncError('server');
  return result;
}

// No answer, a page instead of JSON (a wrong address, or access isn't "Anyone"), or blocked by CORS:
// from here, they all look the same.
async function ask({ url, key }, params) {
  let result;
  try {
    result = await viaFetch(`${url}?${new URLSearchParams({ key, ...params })}`);
  } catch {
    throw new SyncError(navigator.onLine === false ? 'offline' : 'unreachable');
  }
  return checked(result);
}
function checked(result) {
  if (result?.error === 'unauthorized') throw new SyncError('key');
  if (result?.error === 'busy') throw new SyncError('busy');
  if (!result?.ok) throw new SyncError('server');
  return result;
}

// One image of my character: { stage, hash, data }, or null.
export const fetchImage = async (stage) => (await ask(getSettings(), { image: stage })).image;

// Too big for a GET. As plain text, which needs no preflight.
export async function sendImage(image) {
  const { url, key } = getSettings();
  const response = await fetch(`${url}?${new URLSearchParams({ key })}`, {
    method: 'POST', body: JSON.stringify({ image }), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(IMAGE_TIMEOUT),
  });
  return checked(await response.json()).images;
}

async function viaFetch(address) {
  // No headers and no cookies: a "simple" request, which needs no CORS preflight.
  const response = await fetch(address, {
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  return response.json();
}
