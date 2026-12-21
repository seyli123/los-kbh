// Keeps the app's own files, the fonts and the map library on the phone, so the app opens fast
// and without internet. Nothing else: never my missions, my key or the script's address.
//
// FILES is filled in by `node tools/stamp.mjs`. Run it after every change to the app, or phones
// keep the old version. A test checks it.

/* FILES */
const FILES = {
  './': 'sha256-kzi13BJhBziZbX7bw1qyUWuP2YgjbtKj6JDibIqpEUI=',
  'css/style.css': 'sha256-njFGQs/UtC+ixI3y2CaeNN/Ba9Q74Ab6cTQT6ILh0Ag=',
  'js/app.js': 'sha256-/6aXHPpPNvivTldsfDkodCwjgAKE6Zee27SptUdYzWw=',
  'js/arrival.js': 'sha256-oh4VuJ0xXtCMaR+cIeiFHlNgOZWuXMRVP+fI++Hngok=',
  'js/boss-screen.js': 'sha256-t+JwbxKJqcirH8PB+0YqBKbFv1tObN9P88bUoPnidH4=',
  'js/boss.js': 'sha256-Gf9BWrYWWq8JCyf2Wvv7ekT3KLhET+9XJhvyn4Cpp+8=',
  'js/cash-screen.js': 'sha256-1IGyKzwpEaRDIE+/iimjc2WFgKwOR+ZDo0EGalN/zOo=',
  'js/character-screen.js': 'sha256-4UvXkHBj+AXJjkdqXtGkrSBu09rHpVRrB3poeTniA7k=',
  'js/character.js': 'sha256-md/KffkiQJFiLw2hjaRCTbU7gEobz8nh07ibfEvPL3w=',
  'js/cleared.js': 'sha256-rltT3KUp3okDrEHTcCI6gXClGqrk9tNM8lQszTM7iTg=',
  'js/coming.js': 'sha256-DuK6VXClenKUZx1s45UNqhHcWjOzQ3gvDTZPeGZKLpo=',
  'js/config.js': 'sha256-1ixCGXhHJGtx+y1MfdFck7o1Vl67QOUgt+5j572NHA0=',
  'js/cutout.js': 'sha256-6SFcuYWZPaPhdqSW34O1Z0JMCXxq5DGyVPYfaEAcyCE=',
  'js/effects.js': 'sha256-mIPvGMTL62eqqiVkmsiJiYfXTTzeQ+aCWLKJMfM4OB4=',
  'js/every.js': 'sha256-WstcsHt6kyWw2cI8nX1/0zMcY6/bciOyKy+axDuAmGI=',
  'js/geo.js': 'sha256-C5FV2GSdvHyPzfqlgBiZ7DMAvwlr3QC4jm5geZh387Q=',
  'js/heist-screen.js': 'sha256-Dsqp59zmNpYEi/sZrp7bCPMqYyMiDFbaIvkunkAeRGY=',
  'js/heist.js': 'sha256-X0nPXcs3Wsn/lMu5yYLQAjxX4oihI8o99qUBZVjAKdM=',
  'js/html.js': 'sha256-u0TfN4HSq3xNhu2HPw+LoQMq4/YlvdMBFJT1osnAwu8=',
  'js/icons.js': 'sha256-lNG5SYLhjIlpGqjnx5kkPz7ulLtwoE9gaiII4Qi+Dn0=',
  'js/images.js': 'sha256-CLdZCQACZTzxjELtdJ78EunU3oY8Ov9nFTk0HrREhr0=',
  'js/invites.js': 'sha256-rmLC9SnjgT8yCyqJw++R3hV3ILE0tt9g6l1ulbOeGOQ=',
  'js/map-style.js': 'sha256-20+W99/P/pDhDfbtiKgx4PAorJAmgDCKb+0nIOuS8so=',
  'js/map.js': 'sha256-K7iGjVu/f6VRM3Qbgqab+63GXWn24BfIQ75b9oFx3gA=',
  'js/missions.js': 'sha256-hl1ghITKAElphDxr7yPu8rHWeIe+GdAsjpUqb8PrIos=',
  'js/money.js': 'sha256-cgD8Xw71SD3XB/KmIyehw0ZI6HRoVK/D4UWRHefK2uc=',
  'js/night-db.js': 'sha256-q/HCifITkenpmqJUT0canWK1poyzHbhCXc06kncs3i0=',
  'js/night.js': 'sha256-MW/+ZFqVFOdUdu7+WQPIyyx29nO84ybAk0MquuLLMJg=',
  'js/noise-gate.js': 'sha256-bDZQYG2krVqSC+3gGO3namMImd2M6FyfXlJP5wCvOgQ=',
  'js/offers.js': 'sha256-pm4GQy0gKo//bx0878767tEFzbFEZ/Ys9hiPeB4JgLA=',
  'js/places.js': 'sha256-tZUWq3dwT/jW4Iw+1T7/40nIBCAUPq7naSNooVzTszQ=',
  'js/queue.js': 'sha256-uMrgvmrmJyNaAk+j7M23RTla6AZJw8v9fV9oFbnBk9U=',
  'js/radio-screen.js': 'sha256-PCx9oMbpVPbqaRO/+VOAh5VgJPhyOOzA2tcU0nzSt/U=',
  'js/radio.js': 'sha256-n3jtFDqZ5rl14B1tVWNbYTOtLF7dlbMthUJSnoE2eA8=',
  'js/recap-screen.js': 'sha256-JIMYBpn3frifQwAjz50DhXlKciGh6tsEw1u6nRhXc04=',
  'js/recap.js': 'sha256-UTQKuaw3XAx1772tXft1wM02JzUf6ngdaMt57GHz/yg=',
  'js/safehouse-screen.js': 'sha256-0SsaLPcMpNR9WMm52h9J+1h/ywsnEBp3aZ5ffnXBl/g=',
  'js/safehouse.js': 'sha256-GVYFLY6zuTAppYE0e9HmalGlQ97ohbLBQ+NzfvdTdj4=',
  'js/sample-data.js': 'sha256-jIUbVqmfAH85f21wxXqa2R6e/x4kwIg955CNRT2DR0g=',
  'js/settings-screen.js': 'sha256-w6Kn7BV5Miu+1NEeLYDPX03pc/oA/ujJFU+cfiu/VAM=',
  'js/silhouettes.js': 'sha256-jp4M943qFzXpceCeAeU5IKjhReIzwoKItQkQ9NzF+G0=',
  'js/skies.js': 'sha256-ZbRGpAuJH5rIuMoiJBQCAkJxhxlmirafSgNa79iIvW0=',
  'js/spotify.js': 'sha256-TAJfPkCfyWWNcnjjHOdbghNMrUYRRBvjTsC23QQBqQ0=',
  'js/status.js': 'sha256-X3/PdDwpn4I452G5lA7CKW5pdsaLJmjav2IQ56VOUs4=',
  'js/storage.js': 'sha256-vq0hr6yRgNv0iMDXSEtA0hPR1eepoYqgtZkSbaK6yMo=',
  'js/store.js': 'sha256-Spqpw+Mw+cZEWvpxfehZ7iY1qrfaf5XTXJ4oqfoY828=',
  'js/sun.js': 'sha256-tocqvkq3FDYF0dqNQAIDVPFFqJlWB9jcMhjF8OzKO2o=',
  'js/sunset.js': 'sha256-pHDzRU+Uy0L58nxeMvB2mZHyIks7strDEDSPnNCINCo=',
  'js/swipe.js': 'sha256-KvMomHTnfwMyMXtFEkhLlKxVw/uAmLAIkFX8vB06Efw=',
  'js/sync.js': 'sha256-fvrFQjnEOqXtgki+qnFpPlxbccwZEy5QK2g5Z1V3NF0=',
  'js/tapes-screen.js': 'sha256-CqJnTlFzX4jhjBDidzmFSlccVrPYUpcEyfvViRYbGW0=',
  'js/titles.js': 'sha256-76VlUooLB5m0h2JlSU1mu2u1S/d3D6bZiqi6LzraA14=',
  'js/tones.js': 'sha256-2miYgypzETk+OLmiThw8F1wTgn7FSsAPYXobL+ys7pM=',
  'js/update.js': 'sha256-WVl3t4RfJzpI7D2+QViYjKjW1HEVR+ZitGPavT2NJYU=',
  'js/wallet.js': 'sha256-mO2WSvJXfLwXrYQ8du6PHrdEYRJZPLZ6IxOlMWuGWmY=',
  'js/wanted-screen.js': 'sha256-LK6tTbTYV7TUY9xsA0XQVljqIMMq0rfUBMiZE7sb8Io=',
  'js/wanted.js': 'sha256-+UNNVWhzuFCz54+57u2s1gti+uPjVEncZ+a+CBZbDUI=',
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
const LIBRARIES = 'missions-libraries-v2'; // raise after changing one of these
const MAP_LIBRARY = 'https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl';
const FONTS = 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&family=VT323&display=swap';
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
