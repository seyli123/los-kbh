// Keeps the app's own files, the fonts and the map library on the phone, so the app opens fast
// and without internet. Nothing else: never my missions, my key or the script's address.
//
// FILES is filled in by `node tools/stamp.mjs`. Run it after every change to the app, or phones
// keep the old version. A test checks it.

/* FILES */
const FILES = {
  './': 'sha256-5sZOqiWqJKb0noX/QfNwg2m2/I2HBgrZimW4hDylIN4=',
  'css/style.css': 'sha256-zgrt3v16HGxHxMQEgZEc3CByzIrt3M4OLcbQJ+6+c8M=',
  'js/app.js': 'sha256-r+7zrFEFH5OGsekcgjlHyY+/fw1daBLYKwCcwXMl+dg=',
  'js/arrival.js': 'sha256-oh4VuJ0xXtCMaR+cIeiFHlNgOZWuXMRVP+fI++Hngok=',
  'js/cash-screen.js': 'sha256-Jrjculca/4dUc83Vg+at2fQ1U7Dcni0lMgx/PUDvQ6c=',
  'js/character-screen.js': 'sha256-s9uQJUsJsNMSmbOVEeXA4D1MjVYyjAl/XX1ru/fHtc8=',
  'js/character.js': 'sha256-j6eKEcA8qd9lMWcDP5MhZELI3nTCCO1Ix2A5uB869XE=',
  'js/cleared.js': 'sha256-nx2b+V4d1uKCjFRWC8Lt0M5/iN7yssCMDEmeymgzMj8=',
  'js/config.js': 'sha256-LB6+jrWzuEQYJqMoz1Nr0m5LyO5VqIuKyKa3fgkDtQw=',
  'js/cutout.js': 'sha256-6SFcuYWZPaPhdqSW34O1Z0JMCXxq5DGyVPYfaEAcyCE=',
  'js/effects.js': 'sha256-7CIFF0JSBegD90aULiyx97a1bAEwSIf6Xf7HwNFEnKs=',
  'js/geo.js': 'sha256-C5FV2GSdvHyPzfqlgBiZ7DMAvwlr3QC4jm5geZh387Q=',
  'js/html.js': 'sha256-u0TfN4HSq3xNhu2HPw+LoQMq4/YlvdMBFJT1osnAwu8=',
  'js/icons.js': 'sha256-4xyJ/TWfgjkcE+At84kHD7kg5atbC69e2SDE/2Po+u0=',
  'js/images.js': 'sha256-CLdZCQACZTzxjELtdJ78EunU3oY8Ov9nFTk0HrREhr0=',
  'js/invites.js': 'sha256-rmLC9SnjgT8yCyqJw++R3hV3ILE0tt9g6l1ulbOeGOQ=',
  'js/map-style.js': 'sha256-20+W99/P/pDhDfbtiKgx4PAorJAmgDCKb+0nIOuS8so=',
  'js/map.js': 'sha256-b2hbmKS/09ZHEj+6QOufSl47Cj/sQwF3Kv/iL3fnz0M=',
  'js/missions.js': 'sha256-q9VpH7rKIpFMJ9+1RPt0q9S//ljFQAeUbzEPf4gpiqA=',
  'js/money.js': 'sha256-cZHWJeGnunZhu+wbvpkzpoSILjMF8xbqdo4BVXYKuR4=',
  'js/offers.js': 'sha256-c5JLcAUmRpOeXRrpoR4QQhonWwFghQyd174lCytBSbE=',
  'js/places.js': 'sha256-tZUWq3dwT/jW4Iw+1T7/40nIBCAUPq7naSNooVzTszQ=',
  'js/radio-screen.js': 'sha256-r5qISVxIJdnkZuE4NrfE22wk6Rn294/72foogaiB9sE=',
  'js/radio.js': 'sha256-3jBKmSj3OZBFTw8zyAW/dSUOyKQViTfC+WA+apgbS2M=',
  'js/recap-screen.js': 'sha256-FipB/KgG5X5WyDu+kUaGdwinUnwL8XD2vyLD+RxVRKg=',
  'js/recap.js': 'sha256-50nchO3vAUJBVsupaqSv+5OngN4XNZzWdd6P0N7HtVQ=',
  'js/sample-data.js': 'sha256-ylMKFx/FKdrFnzuxJlJCqIF0kEbYOEm64YKHwTLNtPo=',
  'js/settings-screen.js': 'sha256-B+gEXGfBjp1nlghH8EFQvWalfVHnnm6szDLp1LVllR4=',
  'js/silhouettes.js': 'sha256-jp4M943qFzXpceCeAeU5IKjhReIzwoKItQkQ9NzF+G0=',
  'js/skies.js': 'sha256-ZbRGpAuJH5rIuMoiJBQCAkJxhxlmirafSgNa79iIvW0=',
  'js/spotify.js': 'sha256-TAJfPkCfyWWNcnjjHOdbghNMrUYRRBvjTsC23QQBqQ0=',
  'js/status.js': 'sha256-X3/PdDwpn4I452G5lA7CKW5pdsaLJmjav2IQ56VOUs4=',
  'js/storage.js': 'sha256-vq0hr6yRgNv0iMDXSEtA0hPR1eepoYqgtZkSbaK6yMo=',
  'js/store.js': 'sha256-Spqpw+Mw+cZEWvpxfehZ7iY1qrfaf5XTXJ4oqfoY828=',
  'js/sun.js': 'sha256-tocqvkq3FDYF0dqNQAIDVPFFqJlWB9jcMhjF8OzKO2o=',
  'js/sunset.js': 'sha256-pyCYGgnEqBaigvUfKjClBHlfiQhDX5T36SkvwwUvcDY=',
  'js/swipe.js': 'sha256-NpceZuYmNEMt+4coCSPAxw/Guqo7Vz2XuHHiGWLfXAQ=',
  'js/sync.js': 'sha256-CyBXEqWZVfAycvfc2GDQWYE+MQUGYWt0Xg6z48Nf/RY=',
  'js/titles.js': 'sha256-76VlUooLB5m0h2JlSU1mu2u1S/d3D6bZiqi6LzraA14=',
  'js/update.js': 'sha256-WVl3t4RfJzpI7D2+QViYjKjW1HEVR+ZitGPavT2NJYU=',
  'js/wallet.js': 'sha256-U2dhE+h749ge2+Rr6A+Yhsfl2yG8X47EPcG/of7pklQ=',
  'sounds/register.wav': 'sha256-JaLGzcEHxfVRjg3s9/Gt/OJ3cEedoQ/CmWA5aUv3iRU=',
  'images/titles/afternoon.png': 'sha256-Qr4vlX8UkIh5uDU/Rs6DuArHDYf4EbGKPmGk1e7NTew=',
  'images/titles/anytime.png': 'sha256-T3QjFO20nzhTCVmUks8LvDaeoKAuws6GT48VjcZ+cKw=',
  'images/titles/cash.png': 'sha256-7pPj8IvkSnDryxg0Cci/Mlnlq2PilgjcnkakCjrlT7Y=',
  'images/titles/character.png': 'sha256-XxhYlejzbOxE3WuQgduMEFVyn9CAcetG40JiDeijfqI=',
  'images/titles/cold.png': 'sha256-OCN/WFRNhmdNB57ZYt5l70bTgYO+rrDi+VApW+0/TI4=',
  'images/titles/copenhagen.png': 'sha256-OsJP78x0qD3U4IrrrK99oXkEJ601DpmlnC/y95t+rzA=',
  'images/titles/evening.png': 'sha256-+QCWoLaIfI2KWBPVXtfFMKOtGE/WXegvVk3GD857mAk=',
  'images/titles/heat.png': 'sha256-g9FNtJnapN/9tj2YrKabA2M93BL+GqAb/aEQv9nIG+4=',
  'images/titles/mission-complete.png': 'sha256-/1SC73nYTwwsG3qj2Ioh1jWgloaDRmd6LJ+g3Q2jPJE=',
  'images/titles/mission-passed.png': 'sha256-AQoRTJqze+9d8kX3sA+luuenlXEXP8u88KCg2mAsp2E=',
  'images/titles/missions.png': 'sha256-SqjgvPt8+yDY9r0AFb8bjYWJkmnThoX0VmSufq3X0Ho=',
  'images/titles/morning.png': 'sha256-9cnK8U9dn1uVwpxzPNxBDQObFtIalWMAdYV2q9WjG0Q=',
  'images/titles/payday.png': 'sha256-ShaBvxXPwipMGp7C+5dzXGefh0EEE3aMYznUzDDh+UQ=',
  'images/titles/payments-cleared.png': 'sha256-Iz87yxk/MDGrqvBl18O/oY4RxyTXaV6gnRjCZbJKXHw=',
  'images/titles/purchases.png': 'sha256-YWf9OhD15WnQBjER44Pwbsem33i84yrRDI+Lt4OSDWY=',
  'images/titles/settings.png': 'sha256-k9ONJZiIWGzFpUoxqS/aIsT/ca86wFFKh+eFxiZzZXY=',
  'images/titles/this-months-missions.png': 'sha256-HAQbyFo5qzeU7aJ1EqhAkJ0bnQ7suAwv0/dBIudgoO0=',
  'images/titles/todays-moves.png': 'sha256-2wx1sXndb08jHE82+7ltMQzr/oRnTB3Qj9nUWytqkdU=',
  'images/titles/upcoming.png': 'sha256-XVy2BKwqBpuvxxUWPI2ZE9gCQNKQPOuQTxeXg1usSuk=',
  'images/titles/vault.png': 'sha256-ZmTCySJ5XUmHlsByLRQmKTBxi36a/Zw74rAqU7D8U9k=',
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
