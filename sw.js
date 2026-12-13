// Keeps the app's own files, the fonts and the map library on the phone, so the app opens fast
// and without internet. Nothing else: never my missions, my key or the script's address.
//
// FILES is filled in by `node tools/stamp.mjs`. Run it after every change to the app, or phones
// keep the old version. A test checks it.

/* FILES */
const FILES = {
  './': 'sha256-9RfoewLJ99+smZ8A0LVmXhoARVdmuv/HAI6EBAURfuc=',
  'css/style.css': 'sha256-/urwh04VpPFPmK0DrseiTwBeA76x/uyxLAFKdlKD4u0=',
  'js/app.js': 'sha256-yFqlFT2jChw8RFdSRMRNSXmEErNdYpG8g5O+I7my+TU=',
  'js/config.js': 'sha256-wLnFn/fKenKi0Kksh1UwfRKUzysLLirtZs3XpQ/JyNQ=',
  'js/geo.js': 'sha256-EyUKg1ARZbIy+wQpFbVQCbazNtP5sZjL/Gni7wO9MbA=',
  'js/html.js': 'sha256-u0TfN4HSq3xNhu2HPw+LoQMq4/YlvdMBFJT1osnAwu8=',
  'js/icons.js': 'sha256-+CNRUVZE2KevsaI0bDNUuJxp0r7TydL4YzVzwNsHibw=',
  'js/map-style.js': 'sha256-Ml71+xpJaWP5gchky47NRgBpA6r8F5KcR9IQs0dE+/w=',
  'js/map.js': 'sha256-a+Z+n5X6oOl4bWVHJo3pKKjaVoZvKiPSvoXFUiG35SU=',
  'js/missions.js': 'sha256-JPLdx1cHlmmqHYXTBd86b8R1hKlHVFslboAfGr9KiN8=',
  'js/places.js': 'sha256-sCIvMWARnLTTPtLOEDRSGMXBRMOoFdxw6T3MjvSUHDw=',
  'js/sample-data.js': 'sha256-jFfQH6s8HH44uAxy3Ml+UvCLmBWMFsNtbdSD65f468o=',
  'js/settings-screen.js': 'sha256-QLpXN6279iuoTcFvq49JeW6jSd5sHuU4W+6RfZqWgi4=',
  'js/status.js': 'sha256-yXM6Voy4v03AC0oQvqeiSp5JlVHkuea7XtNuPrMVRD8=',
  'js/storage.js': 'sha256-vq0hr6yRgNv0iMDXSEtA0hPR1eepoYqgtZkSbaK6yMo=',
  'js/store.js': 'sha256-p1yDAJRG1k42g/gf/iI5at7ZBKSriUj0P4D/p9pbyq4=',
  'js/swipe.js': 'sha256-NpceZuYmNEMt+4coCSPAxw/Guqo7Vz2XuHHiGWLfXAQ=',
  'js/sync.js': 'sha256-H8NYIh/NkgBVGLnw+rXG59vFUvFxxmQUCVacwuSqmLg=',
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
