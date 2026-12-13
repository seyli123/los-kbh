// The connection to my Apps Script: its address and key, fetching missions,
// keeping the game the same in every browser, and the last result. Everything is kept
// in this browser's localStorage too.
import { forgetPlaces } from './places.js';
import { read, remove, write } from './storage.js';
import { liveDone, updateLiveGame } from './store.js';

const SETTINGS_KEY = 'missions.settings.v1';
const CACHE_KEY = 'missions.cache.v1';
const HOME_KEY = 'missions.home.v1';
const UNSENT_KEY = 'missions.unsent.v2';
const SEND_AT_ONCE = 40; // ids, to keep the address short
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
  remove(HOME_KEY);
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

// Saves the connection only if it works. Leave out the home address if I didn't change it.
export async function connect(connection, home) {
  const result = await request(connection);
  write(SETTINGS_KEY, { mode: 'live', ...connection });
  keep(result);
  remove(UNSENT_KEY); // tell this script everything, see getUnsent
  if (home !== undefined) setHome(home);
  else if (getHome() && !result.home) setHome(getHome()); // a new script doesn't know it yet
  // Get the game right away. If that fails, the next sync does it.
  try { await sync(); } catch (error) { console.warn('Connected, but could not load the game yet', error); }
}

// { at, missions, upcoming, trips } from the last sync, or null.
export const getCached = () => read(CACHE_KEY);
const keep = ({ missions, upcoming, trips }) => write(CACHE_KEY, { at: Date.now(), missions, upcoming: upcoming || [], trips: trips || [] });

// My home address. Like the key, it's only in this browser and in my script.
export const getHome = () => read(HOME_KEY)?.address || '';
export const setHome = (address) => write(HOME_KEY, { address, unsent: true });

// Sends what I finished, and gets the missions and the game: my cash, and what is finished
// on today's list. Safari and the home screen app each have their own storage, so without
// the script they would be two different games.
export async function sync() {
  const { url, key } = getSettings();
  let result;
  let left;
  let homeWaits;
  do {
    const sending = Object.entries(getUnsent()).slice(0, SEND_AT_ONCE);
    const home = read(HOME_KEY);
    result = await request({ url, key }, sending, home?.unsent ? home.address : undefined);
    const now = getSettings();
    if (now.url !== url || now.key !== key) return; // reconnected in the meantime
    keep(result);
    // Another browser can have changed it. Not if I changed it here during this request.
    const knowsHome = typeof result.home === 'string'; // an older script doesn't
    if (knowsHome && JSON.stringify(read(HOME_KEY)) === JSON.stringify(home)) write(HOME_KEY, { address: result.home });
    homeWaits = knowsHome && read(HOME_KEY)?.unsent;
    // An older version of the script has no game. Then the changes wait for the new one.
    if (!Number.isFinite(result.cash)) return;
    left = getUnsent();
    for (const [id, change] of sending) if (left[id] === change) delete left[id]; // not if I changed it meanwhile
    write(UNSENT_KEY, left);
  } while (homeWaits || Object.keys(left).length);
  // Everything is sent, so the script's game is complete.
  updateLiveGame(result, result.missions.flatMap((m) => [m.id, ...(m.aliases || [])]));
}

// Changes wait here until the script has answered: { id: "350.1765500000" }, which is the
// reward and the time in seconds, { id: "drop.1765500000" } when I dropped it, or { id: "" }
// when I undid it.
function getUnsent() {
  // The first time, the script needs to hear everything that was finished in this browser.
  return read(UNSENT_KEY) || Object.fromEntries(Object.entries(liveDone()).map(([id, done]) => [id, describe(done)]));
}
const describe = (done) => (done ? `${done.dropped ? 'drop' : done.reward}.${Math.floor(Date.parse(done.at) / 1000)}` : '');

// Call this after finishing, dropping or undoing a mission, and then sync().
export function noteChange(id) {
  write(UNSENT_KEY, { ...getUnsent(), [id]: describe(liveDone()[id]) });
}

export class SyncError extends Error {
  constructor(code) { super(code); this.code = code; }
}

async function request({ url, key }, changes = [], home) {
  const params = new URLSearchParams({ key });
  const done = changes.filter(([, change]) => change).map(([id, change]) => `${id}.${change}`);
  const undone = changes.filter(([, change]) => !change).map(([id]) => id);
  if (done.length) params.set('done', done.join(','));
  if (undone.length) params.set('undone', undone.join(','));
  if (home !== undefined) params.set('home', home);
  const address = `${url}?${params}`;
  let result;
  try {
    result = await viaFetch(address);
  } catch (error) {
    if (navigator.onLine === false) throw new SyncError('offline');
    if (['TimeoutError', 'AbortError'].includes(error.name)) throw new SyncError('unreachable');
    // Blocked by CORS looks the same as no answer, so try once more as a script.
    result = await viaScript(address);
  }
  if (result?.error === 'unauthorized') throw new SyncError('key');
  if (!result?.ok || !Array.isArray(result.missions)) throw new SyncError('server');
  return result;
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
