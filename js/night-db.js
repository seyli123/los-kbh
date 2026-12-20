// The nights and their tapes, in IndexedDB on this phone. Never sent anywhere: not to the script, not synced, and
// sw.js doesn't touch them. The audio is plain bytes, not a Blob, because WebKit can't always keep those (like the
// images in images.js).
//   nights: { id, start, end, window, rungAt, gaps, sounds, cut, status, lastSeen, day, hours }
//   clips:  { id, nightId, at, length, mime, levels, bytes }   `at` is when its audio begins, in ms
import { read, write } from './storage.js';

const NAME = 'missions-safehouse';
const PERSIST_KEY = 'missions.persist.v1'; // asked once

let opening = null;
function open() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('nights', { keyPath: 'id' });
      db.createObjectStore('clips', { keyPath: 'id' }).createIndex('nightId', 'nightId');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
  return opening;
}

// One transaction; `work` gets the stores and returns a request, whose result is the answer
async function use(names, mode, work) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(names, mode);
    const stores = names.map((name) => t.objectStore(name));
    const request = work(...stores);
    t.oncomplete = () => resolve(request?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('aborted'));
  });
}

export const newId = () => Date.now().toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => (n % 36).toString(36)).join('');

export const saveNight = (night) => use(['nights'], 'readwrite', (nights) => nights.put(night));
export const getNight = (id) => use(['nights'], 'readonly', (nights) => nights.get(id));
// The newest first
export const allNights = async () => ((await use(['nights'], 'readonly', (nights) => nights.getAll())) || []).sort((a, b) => b.start - a.start);

export const saveClip = (clip) => use(['clips'], 'readwrite', (clips) => clips.put(clip));
// The first first
export const clipsOf = async (nightId) => ((await use(['clips'], 'readonly', (clips) => clips.index('nightId').getAll(nightId))) || []).sort((a, b) => a.at - b.at);
export const deleteClip = (id) => use(['clips'], 'readwrite', (clips) => clips.delete(id));

export async function deleteNight(id) {
  const ids = (await clipsOf(id)).map((clip) => clip.id);
  await use(['nights', 'clips'], 'readwrite', (nights, clips) => { ids.forEach((clip) => clips.delete(clip)); return nights.delete(id); });
}
// Only the tapes: the night stays, because its hours count in the game
export async function deleteTapes(nightId) {
  const ids = (await clipsOf(nightId)).map((clip) => clip.id);
  await use(['clips'], 'readwrite', (clips) => { ids.forEach((clip) => clips.delete(clip)); });
}
export const deleteAll = () => use(['nights', 'clips'], 'readwrite', (nights, clips) => { clips.clear(); return nights.clear(); });

// "4.2 MB", or null when the browser doesn't tell
export async function storageUsed() {
  try {
    const { usage } = await navigator.storage.estimate();
    return usage < 1048576 ? `${Math.max(1, Math.round(usage / 1024))} KB` : `${(usage / 1048576).toFixed(1)} MB`;
  } catch { return null; }
}

// Asks the browser once not to clear the tapes when the phone runs low on space
export async function persistOnce() {
  if (read(PERSIST_KEY) || !navigator.storage?.persist) return;
  write(PERSIST_KEY, true);
  try { await navigator.storage.persist(); } catch { /* it may still clear them */ }
}
