// New versions of the app. The service worker (sw.js) downloads one in the background, and
// here we switch to it.
const PLACE_KEY = 'missions.place.v1';
const TOOK_TOO_LONG = 4000;

let registration = null;
let switching = false;

// Only on the real site: on localhost, old files from the cache would be confusing. Add ?sw
// to the address to try it there.
const isWanted = () => 'serviceWorker' in navigator
  && (location.hostname.endsWith('.github.io') || new URLSearchParams(location.search).has('sw'));

// Calls onReady once a new version is complete and waiting.
export async function watchForUpdates(onReady) {
  if (!isWanted()) return;
  const worker = navigator.serviceWorker;
  // The first service worker takes over too, but then this page is already the newest one.
  const hadVersion = Boolean(worker.controller);
  worker.addEventListener('controllerchange', () => { if (hadVersion && !switching) onReady(); }); // another tab switched
  // The first time, it downloads everything again. Let the app itself go first.
  if (document.readyState !== 'complete') await new Promise((done) => window.addEventListener('load', done, { once: true }));
  try {
    registration = await worker.register('sw.js', { updateViaCache: 'none' });
  } catch (error) {
    console.warn('The app works, but not without internet', error);
    return;
  }
  const isReady = () => registration.waiting && registration.active;
  if (isReady()) onReady();
  registration.addEventListener('updatefound', () => {
    const found = registration.installing;
    found?.addEventListener('statechange', () => { if (found.state === 'installed' && isReady()) onReady(); });
  });
}

// The app can stay open for days, so look again every time I come back to it.
export const checkForUpdate = () => registration?.update().catch(() => { /* offline */ });

// Reloads into the new version, at the same place. `tapped`: reload even if the service worker
// doesn't react. By itself it never does that, or the app could keep reloading.
export function switchVersion(place, { tapped = false } = {}) {
  try { sessionStorage.setItem(PLACE_KEY, JSON.stringify(place)); } catch { /* starts on the map */ }
  switching = true;
  const next = registration?.waiting;
  if (!next) { location.reload(); return; }
  // Not at controllerchange: the old files can still be on their way out then.
  next.addEventListener('statechange', () => { if (next.state === 'activated') location.reload(); });
  next.postMessage('switch');
  if (tapped) setTimeout(() => location.reload(), TOOK_TOO_LONG);
}

// Where I was before that reload: { tab, scroll }, once.
export function takePlace() {
  try {
    const place = JSON.parse(sessionStorage.getItem(PLACE_KEY));
    sessionStorage.removeItem(PLACE_KEY);
    return place;
  } catch { return null; }
}
