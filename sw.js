// Keeps the app's own files, the fonts and the map library on the phone, so the app opens fast
// and without internet. Nothing else: never my missions, my key or the script's address.
//
// FILES is filled in by `node tools/stamp.mjs`. Run it after every change to the app, or phones
// keep the old version. A test checks it.

/* FILES */
const FILES = {
  './': 'sha256-wo4n/SKPghzvr5VEr5YaTJvJjO9bJX1c3j5rHKJiVQE=',
  'css/style.css': 'sha256-n6Kuu4VfE7JPFrP1aEhdGfACCW2BVpZy5kvbfM9rURU=',
  'js/app.js': 'sha256-Bc4v/ijWcIOH4FjM2faaYowmrLQH+Xg4/TOy4H9+zks=',
  'js/character-screen.js': 'sha256-3xdJz6xOr1yxeUlh9WTk24Q84n2Aq8u+WMPe1wA3pjM=',
  'js/character.js': 'sha256-8S9889XUPdEOLsm2IOd1YsfrFAULfrZ9kY1sIE9U6D0=',
  'js/config.js': 'sha256-93TilUdfmDWEHjwx/hSm9EkgJp4HQ8FVDd2RzXqn5as=',
  'js/cutout.js': 'sha256-3AVtodRHc1px9nc0vkREqjsz8JDaN3YBNa6ukUcnPP0=',
  'js/geo.js': 'sha256-zn+/zByrfZIfgxDK301AVRYl6/DpQ4sfpZr7rNLj/SI=',
  'js/html.js': 'sha256-u0TfN4HSq3xNhu2HPw+LoQMq4/YlvdMBFJT1osnAwu8=',
  'js/icons.js': 'sha256-eTApbM8Yf8rsLcI0CqafhnjAl5olEXr5jrwxkmV56bQ=',
  'js/images.js': 'sha256-XKQAnOPn4E2PrwnKOnrqLfd8QDPhRND2M4l0muLYyuE=',
  'js/map-style.js': 'sha256-Ml71+xpJaWP5gchky47NRgBpA6r8F5KcR9IQs0dE+/w=',
  'js/map.js': 'sha256-8X1CrQvsBrhwYOeaYAWQWYg/PgHsLMVGzzLpG6kmg+w=',
  'js/missions.js': 'sha256-4OGX/KEqHxMIEn6DvZp5OyZ/l1A0jH8nR8c5uYU5jXk=',
  'js/places.js': 'sha256-tZUWq3dwT/jW4Iw+1T7/40nIBCAUPq7naSNooVzTszQ=',
  'js/sample-data.js': 'sha256-J+KZ7sg7zz3HTg6/FTcmGcrASPnt5A2qQ12yS9zj5Ag=',
  'js/settings-screen.js': 'sha256-N9v9IjEWLVuvq8g9PYGKoSr8JQ7FFD98Dv4m1z7moeQ=',
  'js/silhouettes.js': 'sha256-jp4M943qFzXpceCeAeU5IKjhReIzwoKItQkQ9NzF+G0=',
  'js/skies.js': 'sha256-ZbRGpAuJH5rIuMoiJBQCAkJxhxlmirafSgNa79iIvW0=',
  'js/status.js': 'sha256-X3/PdDwpn4I452G5lA7CKW5pdsaLJmjav2IQ56VOUs4=',
  'js/storage.js': 'sha256-vq0hr6yRgNv0iMDXSEtA0hPR1eepoYqgtZkSbaK6yMo=',
  'js/store.js': 'sha256-1jBEi8M7qzqLxDLrGbzjccvuwUskFEfBiPJ8YH2cgLc=',
  'js/sun.js': 'sha256-tocqvkq3FDYF0dqNQAIDVPFFqJlWB9jcMhjF8OzKO2o=',
  'js/swipe.js': 'sha256-NpceZuYmNEMt+4coCSPAxw/Guqo7Vz2XuHHiGWLfXAQ=',
  'js/sync.js': 'sha256-vRyU1H+xdJUQ8I/Ojb19bzjZrbNOHGcjQkTMhoBr968=',
  'js/update.js': 'sha256-WVl3t4RfJzpI7D2+QViYjKjW1HEVR+ZitGPavT2NJYU=',
};
/* END */

const VERSION = `missions-app-${hash(JSON.stringify(FILES))}`;
const LIBRARIES = 'missions-libraries-v1'; // raise after changing one of these
const MAP_LIBRARY = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl';
const FONTS = 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&display=swap';
const LIBRARY_HOSTS = ['https://cdn.jsdelivr.net', 'https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

function hash(text) {
  let h = 5381;
  for (const c of text) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h.toString(36);
}

self.addEventListener('install', (event) => { event.waitUntil(Promise.all([keepFiles(), keepLibraries()])); });

// All or nothing. The integrity hashes make sure that old and new files are never mixed, also
// when GitHub Pages is still halfway through an update. Then it fails, and tries again later.
async function keepFiles() {
  const cache = await caches.open(VERSION);
  await cache.addAll(Object.entries(FILES).map(([path, integrity]) => new Request(path, { integrity, cache: 'reload' })));
}

// Nice to have: if this fails, they are kept the next time they're used.
async function keepLibraries() {
  try {
    const cache = await caches.open(LIBRARIES);
    const keep = async (url) => {
      if (!await cache.match(url)) await cache.add(new Request(url, { mode: 'cors', credentials: 'omit' }));
      return cache.match(url);
    };
    const [fonts] = await Promise.all([keep(FONTS), keep(`${MAP_LIBRARY}.js`), keep(`${MAP_LIBRARY}.css`)]);
    // Only the Latin letters, which include æ, ø and å.
    const latin = (await fonts.text()).split('/* latin */').slice(1).map((part) => part.match(/url\((https:[^)]+)\)/)?.[1]);
    await Promise.all([...new Set(latin)].filter(Boolean).map(keep));
  } catch (error) {
    console.warn('Could not keep the fonts or the map library yet', error);
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('missions-') && ![VERSION, LIBRARIES].includes(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// The app decides when, see js/update.js.
self.addEventListener('message', (event) => { if (event.data === 'switch') self.skipWaiting(); });

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = new URL('./', self.location);
  if (url.origin === scope.origin && url.pathname.startsWith(scope.pathname)) {
    const name = url.pathname.slice(scope.pathname.length);
    const path = name === '' || name === 'index.html' ? './' : name;
    if (Object.hasOwn(FILES, path)) event.respondWith(fromApp(path));
  } else if (LIBRARY_HOSTS.includes(url.origin)) {
    event.respondWith(fromLibraries(request));
  }
  // Everything else goes straight to the internet, like without a service worker.
});

async function fromApp(path) {
  const url = new URL(path, self.location).href;
  const kept = await caches.match(url, { cacheName: VERSION });
  if (!kept) return fetch(url, { cache: 'no-cache' });
  // GitHub Pages says they stay fresh for 10 minutes. Safari would then use its own old copy
  // right after switching to a new version, without asking here.
  const headers = new Headers(kept.headers);
  headers.set('cache-control', 'no-cache');
  headers.delete('content-encoding'); // it's unpacked already
  headers.delete('content-length');
  return new Response(kept.body, { status: kept.status, headers });
}

async function fromLibraries(request) {
  const cache = await caches.open(LIBRARIES);
  const kept = await cache.match(request.url);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request.url, response.clone()).catch(() => { /* full */ });
  return response;
}
