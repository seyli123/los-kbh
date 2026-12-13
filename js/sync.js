// The connection to my Apps Script: its address and key, fetching missions,
// keeping the game the same in every browser, and the last result. Everything is kept
// in this browser's localStorage too.
import { startOf } from './character.js';
import { forgetPlaces } from './places.js';
import { read, remove, write } from './storage.js';
import { liveDone, updateLiveGame } from './store.js';

const SETTINGS_KEY = 'missions.settings.v1';
const CACHE_KEY = 'missions.cache.v1';
// My home address, my office address and my character's name. Like the key, they are only in this
// browser and in my script: { address, unsent }, also for the name.
const MINE = { home: 'missions.home.v1', office: 'missions.office.v1', name: 'missions.name.v1', job: 'missions.job.v1' };
const SLEPT_KEYS = { demo: 'missions.slept.demo.v1', live: 'missions.slept.v1' };
const UNSENT_KEY = 'missions.unsent.v2';
const SEND_AT_ONCE = 40; // ids, to keep the address short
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
  forgetPlaces();
}

// Takes what I typed or pasted. The address may already have ?key=... on it.
export function parseConnection(address, key) {
  let url;
  try { url = new URL(address.trim()); } catch { throw new SyncError('address'); }
  const finalKey = key.trim() || url.searchParams.get('key') || '';
  const base = url.origin + url.pathname;
  // Only Google's address: JSONP runs whatever the server sends back.
  if (!ADDRESS.test(base)) throw new SyncError('address');
  if (!finalKey) throw new SyncError('no-key');
  return { url: base, key: finalKey };
}

// Saves the connection only if it works. `mine` has what I changed of my addresses and my name.
export async function connect(connection, mine = {}) {
  const result = await request(connection);
  write(SETTINGS_KEY, { mode: 'live', ...connection });
  keep(result);
  remove(UNSENT_KEY); // tell this script everything, see getUnsent
  for (const name of Object.keys(MINE)) {
    if (mine[name] !== undefined) setMine(name, mine[name]);
    else if (getMine(name) && !result[name]) setMine(name, getMine(name)); // a new script doesn't know it yet
  }
  // Get the game right away. If that fails, the next sync does it.
  try { await sync(); } catch (error) { console.warn('Connected, but could not load the game yet', error); }
}

// { at, missions, upcoming, trips, log, shifts } from the last sync, or null.
export const getCached = () => read(CACHE_KEY);
const keep = ({ missions, upcoming, trips, log, shifts }) => write(CACHE_KEY, { at: Date.now(), missions, upcoming: upcoming || [], trips: trips || [], log: log || null, shifts: shifts || null });

// `name` is a key of MINE.
export const getMine = (name) => read(MINE[name])?.address || '';
export const setMine = (name, text) => write(MINE[name], { address: text, unsent: true });
export const getHome = () => getMine('home');
export const setHome = (address) => setMine('home', address);

// What I tapped for last night, when Apple Health didn't know: { day, hours, unsent }
const sleptKey = () => SLEPT_KEYS[isLive() ? 'live' : 'demo'];
export const getSlept = () => read(sleptKey());
export const setSlept = (day, hours) => write(sleptKey(), { day, hours, unsent: true });

// Sends what I finished, and gets the missions and the game: my cash, and what is finished
// on today's list. Safari and the home screen app each have their own storage, so without
// the script they would be two different games.
// A script from before the character doesn't understand everything. What it can't take waits here
// until the new one answers with a `log`, so the order of updating doesn't matter.
export async function sync() {
  const { url, key } = getSettings();
  let knowsAll = Boolean(getCached()?.log);
  const told = new Set();
  const toTell = () => Object.entries(getUnsent())
    .filter(([id, change]) => knowsAll || (!isExtra(id) && !told.has(`${id} ${change}`)));
  let result;
  let mineWaits;
  do {
    const sending = toTell().slice(0, SEND_AT_ONCE);
    const mine = Object.keys(MINE).map((name) => [name, read(MINE[name])]);
    const slept = read(SLEPT_KEYS.live);
    const extra = Object.fromEntries(mine.filter(([, saved]) => saved?.unsent).map(([name, saved]) => [name, saved.address]));
    if (slept?.unsent) extra.sleep = `${slept.day}.${slept.hours}`;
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
  } while (mineWaits || toTell().length);
  // Everything is sent, so the script's game is complete, except for what an older one can't take.
  const held = Object.entries(getUnsent()).filter(([id, change]) => isExtra(id) && change).reduce((sum, [id]) => sum + (liveDone()[id]?.reward || 0), 0);
  updateLiveGame({ cash: result.cash + held, done: result.done, since: result.log && startOf(result.log.date) }, result.missions.flatMap((m) => [m.id, ...(m.aliases || [])]));
  return result;
}
const isExtra = (id) => /^(gym|meal)-/.test(id); // from the quick buttons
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

// `extra` has my addresses, my name and how long I slept, if those changed.
async function request(connection, changes = [], extra = {}) {
  const done = changes.filter(([, change]) => change).map(([id, change]) => `${id}.${change}`);
  const undone = changes.filter(([, change]) => !change).map(([id]) => id);
  const result = await ask(connection, {
    ...(done.length && { done: done.join(',') }), ...(undone.length && { undone: undone.join(',') }), ...extra,
  });
  if (!Array.isArray(result.missions)) throw new SyncError('server');
  return result;
}

async function ask({ url, key }, params) {
  const address = `${url}?${new URLSearchParams({ key, ...params })}`;
  let result;
  try {
    result = await viaFetch(address);
  } catch (error) {
    if (navigator.onLine === false) throw new SyncError('offline');
    if (['TimeoutError', 'AbortError'].includes(error.name)) throw new SyncError('unreachable');
    // Blocked by CORS looks the same as no answer, so try once more as a script.
    result = await viaScript(address);
  }
  return checked(result);
}
function checked(result) {
  if (result?.error === 'unauthorized') throw new SyncError('key');
  if (!result?.ok) throw new SyncError('server');
  return result;
}

// One image of my character: { stage, hash, data }, or null.
export const fetchImage = async (stage) => (await ask(getSettings(), { image: stage })).image;

// Too big for a GET, so this one needs a working fetch. As plain text, which needs no preflight.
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

// JSONP: Apps Script wraps the JSON in a call to a function we name.
function viaScript(address) {
  return new Promise((resolve, reject) => {
    const name = `missions_${crypto.randomUUID().replaceAll('-', '')}`;
    const script = document.createElement('script');
    const finish = (settle, value) => {
      clearTimeout(timer);
      script.remove();
      window[name] = () => {}; // a late answer should do nothing
      settle(value);
    };
    const fail = () => finish(reject, new SyncError('unreachable'));
    const timer = setTimeout(fail, FETCH_TIMEOUT);
    window[name] = (result) => finish(resolve, result);
    script.referrerPolicy = 'no-referrer';
    script.onerror = fail;
    script.onload = () => setTimeout(fail); // it loaded, but never called us
    script.src = `${address}&callback=${name}`;
    document.head.append(script);
  });
}
