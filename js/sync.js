// The connection to my Apps Script: its address and key, fetching missions,
// telling it what I finished, and the last result. Everything is kept in this
// browser's localStorage.
import { forgetPlaces } from './places.js';
import { read, remove, write } from './storage.js';
import { finishedIds } from './store.js';

const SETTINGS_KEY = 'missions.settings.v1';
const CACHE_KEY = 'missions.cache.v1';
const UNSENT_KEY = 'missions.unsent.v1';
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

// Saves the connection only if it works.
export async function connect(connection) {
  const result = await request(connection);
  write(SETTINGS_KEY, { mode: 'live', ...connection });
  write(CACHE_KEY, { at: Date.now(), missions: result.missions });
  remove(UNSENT_KEY); // a new script has to hear everything again, see getUnsent
}

// { at, missions } from the last sync, or null.
export const getCached = () => read(CACHE_KEY);

export async function sync() {
  const { url, key } = getSettings();
  let more = true;
  while (more) {
    const sending = Object.entries(getUnsent()).slice(0, SEND_AT_ONCE);
    const { missions, saved } = await request({ url, key }, sending);
    const now = getSettings();
    if (now.url !== url || now.key !== key) return; // reconnected in the meantime
    write(CACHE_KEY, { at: Date.now(), missions });
    // An older version of the script doesn't know about this. Then they wait for the new one.
    if (saved === undefined) return;
    const unsent = getUnsent();
    for (const [id, done] of sending) if (unsent[id] === done) delete unsent[id]; // not if I changed it meanwhile
    write(UNSENT_KEY, unsent);
    more = Object.keys(unsent).length > 0;
  }
}

/* ---------- What I finished ---------- */

// The script counts the missions for the 8:00 notification, so it has to know which ones
// are finished. Changes wait here until it has answered: { id: true (done) | false (undone) }.
function getUnsent() {
  const unsent = read(UNSENT_KEY);
  if (unsent) return unsent;
  // The first time, it needs everything on today's list that is finished already.
  const finished = new Set(finishedIds('live'));
  const ids = (getCached()?.missions || []).flatMap((m) => [m.id, ...(m.aliases || [])]);
  return Object.fromEntries(ids.filter((id) => finished.has(id)).map((id) => [id, true]));
}

// Call this after finishing or undoing a mission, and then sync().
export function noteChange(id, done) {
  write(UNSENT_KEY, { ...getUnsent(), [id]: done });
}

export const hasUnsent = () => isLive() && Object.keys(getUnsent()).length > 0;

export class SyncError extends Error {
  constructor(code) { super(code); this.code = code; }
}

async function request({ url, key }, changes = []) {
  const params = new URLSearchParams({ key });
  for (const [name, wanted] of [['done', true], ['undone', false]]) {
    const ids = changes.filter(([, done]) => done === wanted).map(([id]) => id);
    if (ids.length) params.set(name, ids.join(','));
  }
  const address = `${url}?${params}`;
  let result;
  try {
    result = await viaFetch(address);
  } catch (error) {
    if (navigator.onLine === false) throw new SyncError('offline');
    if (error.name === 'TimeoutError') throw new SyncError('unreachable');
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
