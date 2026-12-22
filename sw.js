// Keeps the app's own files, the fonts and the map library on the phone, so the app opens fast
// and without internet. Nothing else: never my missions, my key or the script's address.
//
// FILES is filled in by `node tools/stamp.mjs`. Run it after every change to the app, or phones
// keep the old version. A test checks it.

/* FILES */
const FILES = {
  './': 'sha256-1WKmfbQrXXl6KI7RdJEVyKbN7tW3lk5UDfn7pG6sBzM=',
  'css/style.css': 'sha256-YG0HbxJxanMJIqD+MseDQiFlLuVFLq34AqOGxfxtAEw=',
  'js/abroad.js': 'sha256-uWDegEGLduZ5T34Ol5TIMtvQdfFWo1qGbue+KR19G40=',
  'js/app.js': 'sha256-jn7IHInyssaB/4hfoIKG57/Z7IxxBlxERVAU6JteXjQ=',
  'js/arrival.js': 'sha256-RLhuOAlWrWzhLiGXRvG2Ad3jrdkTlMJmMU8deImLvq4=',
  'js/boss-screen.js': 'sha256-QTtQl5ZBaGcq1AR/8mU6CTjc5Q/PRuhhY+yTgNLQKdw=',
  'js/boss.js': 'sha256-Gf9BWrYWWq8JCyf2Wvv7ekT3KLhET+9XJhvyn4Cpp+8=',
  'js/cash-screen.js': 'sha256-2OJidWw7AR1xtWW4JLWDwjXaUxNFFBj9QpShhb4gD6c=',
  'js/character-screen.js': 'sha256-B0eVcx/7z+NdrVbMZGJ/UbBCj0M7XZOcdRGYyZVsGMA=',
  'js/character.js': 'sha256-v66Jua/+UhDRhEGy7hTE+V5CcSoB4UVMMvi2xaFmx6I=',
  'js/cleared.js': 'sha256-rltT3KUp3okDrEHTcCI6gXClGqrk9tNM8lQszTM7iTg=',
  'js/coming.js': 'sha256-nL8Em7CllK1ZPfSKWp2pu1broQjp0ECL3hOWBxuUtxc=',
  'js/config.js': 'sha256-QBUIS3AQSlGKf2KroLM5VvQBWAXneQMqxE8F5xV51h4=',
  'js/cutout.js': 'sha256-6SFcuYWZPaPhdqSW34O1Z0JMCXxq5DGyVPYfaEAcyCE=',
  'js/demo-route.js': 'sha256-otYB7SpOwrfRkOdgQCfMTvXHntiXbuXwcc025hi0eAs=',
  'js/effects.js': 'sha256-mIPvGMTL62eqqiVkmsiJiYfXTTzeQ+aCWLKJMfM4OB4=',
  'js/every.js': 'sha256-WstcsHt6kyWw2cI8nX1/0zMcY6/bciOyKy+axDuAmGI=',
  'js/friends.js': 'sha256-l2kiBYuSMUo4IiP1ovIWoE37SO3DlJWINeK+xqT62Es=',
  'js/geo.js': 'sha256-jw8qLPG4tfcdjHxr2oYDgpHQkEUxy6i8XukkH9nC6D0=',
  'js/gps-screen.js': 'sha256-P0F2kv78nvufofhkpZzpeCegxPL61jw74C8CLDBCP/A=',
  'js/gps.js': 'sha256-Nch5C6Etmwvu3jRX6/1RysCyYI+/JMTvISnEorwlUms=',
  'js/heist-screen.js': 'sha256-5yeRbmjZvvnAkhAKYT9Zv62T71fE8rYRDXA71ZqCbQA=',
  'js/heist.js': 'sha256-yjlrEWjbvdZfi2QIlCqqVvzusknSgLfQEW4+Gv+XlkQ=',
  'js/html.js': 'sha256-u0TfN4HSq3xNhu2HPw+LoQMq4/YlvdMBFJT1osnAwu8=',
  'js/icons.js': 'sha256-Nt5qytQh1xc3eWgOSNY69Iw+2iOBnYaK6Ea/xuSFWJk=',
  'js/images.js': 'sha256-CLdZCQACZTzxjELtdJ78EunU3oY8Ov9nFTk0HrREhr0=',
  'js/invites.js': 'sha256-rmLC9SnjgT8yCyqJw++R3hV3ILE0tt9g6l1ulbOeGOQ=',
  'js/made-screen.js': 'sha256-MkZ3kjeDq6FUd0JKzsYTM1Ut6bY3Qoy7WR8PKzPdhNM=',
  'js/made.js': 'sha256-BdDr5lGEoOViig6yQwRjUmpWH/JQf5ilae9e61ObqOM=',
  'js/map-style.js': 'sha256-Jm51F7wwBN/Bdl8klAwt184HyM9nZsLQOaivyECTLkw=',
  'js/map.js': 'sha256-M97+VbCmU74GQqu0LHLBn2ACrytOGd1llE1L8pQtJGk=',
  'js/missions.js': 'sha256-BMOUpZDc22HBsA0cbxCukiLFdTab1M/Y0t/z+Jf0CcE=',
  'js/money.js': 'sha256-fKB0QSEoYqXhRLWqL6DpHcnPBaGj0CZ8SjjW24LwZc4=',
  'js/next-card.js': 'sha256-U1lTR3pJ4EOS8lZRcm7XhHz3PwZcwLGdXiJSKkXgtdI=',
  'js/next.js': 'sha256-gHjwu6FfXpZvJIm+neNuk+CFT2FEP+HGKhQw6NBS2Qk=',
  'js/night-db.js': 'sha256-q/HCifITkenpmqJUT0canWK1poyzHbhCXc06kncs3i0=',
  'js/night.js': 'sha256-MW/+ZFqVFOdUdu7+WQPIyyx29nO84ybAk0MquuLLMJg=',
  'js/noise-gate.js': 'sha256-bDZQYG2krVqSC+3gGO3namMImd2M6FyfXlJP5wCvOgQ=',
  'js/offers.js': 'sha256-pm4GQy0gKo//bx0878767tEFzbFEZ/Ys9hiPeB4JgLA=',
  'js/places.js': 'sha256-yNw5uSLVkENV0gZFHNKFgTm2s8fYxuZ7TfdFEhTB+Y8=',
  'js/queue.js': 'sha256-uMrgvmrmJyNaAk+j7M23RTla6AZJw8v9fV9oFbnBk9U=',
  'js/radio-screen.js': 'sha256-dDbIK4qYWjvTX3gK1OaOmcz8NomB2+K6hfYOHNhRW+c=',
  'js/radio.js': 'sha256-QmVAZ4rHrM0dzdN+S4PVPPeG9KbJvUMiLUSD6nFyWbk=',
  'js/recap-screen.js': 'sha256-FAa/CCN2Dby2aIq6rrMdeCTpdjwWV676iNCbNF/wCpQ=',
  'js/recap.js': 'sha256-T665gR7bu5d3SFHZeBuqpt4dDQd0GQAhlW8/V/Vy52U=',
  'js/route-screen.js': 'sha256-dPMb/j4T3gspRQ3VgyiL2rCcL+i8+eR+Xus0Y/Dvgws=',
  'js/routes.js': 'sha256-BzItFXcbsrovoRIbKUqM4P5drlxPHWkn28AW0GdAcK4=',
  'js/routing.js': 'sha256-u8Fd5p7bjgrq3t+vLAqtMHrc71nDjypE3iCd/eF4tHM=',
  'js/safehouse-screen.js': 'sha256-0SsaLPcMpNR9WMm52h9J+1h/ywsnEBp3aZ5ffnXBl/g=',
  'js/safehouse.js': 'sha256-GVYFLY6zuTAppYE0e9HmalGlQ97ohbLBQ+NzfvdTdj4=',
  'js/sample-data.js': 'sha256-nfvwAaIvkPS3KM+Epqmmvq7lWRexR+6rbGa0ECik0MQ=',
  'js/search-screen.js': 'sha256-vOpcnXxCXHxlkS3e9l72wS57xv85kLG5GR9zqZakNPM=',
  'js/search.js': 'sha256-zg1SSZu73LN/6+c3nbtrsqUhlDg63tN8516EBw78s3Y=',
  'js/settings-cash.js': 'sha256-B5yJHjdQtEDKLJn4hXiC0mNZvgfe2sGwxZURUFrwclQ=',
  'js/settings-connection.js': 'sha256-BRGYSb1t6D+V3968k/j7xOBQ0hvglpsqvspc63uyqus=',
  'js/settings-first.js': 'sha256-ERkxek5ZDJ2aBfXt6yWuj0gybC0OMip22RSCIk5gFA8=',
  'js/settings-heists.js': 'sha256-FG225jCoV7dKyqZ6LU2pz6jnD2pY2lTaBCc82aRdcXk=',
  'js/settings-looks.js': 'sha256-/6CK+K6OmYuMvOY/xD/ocMFP3IBBnPASy1FKwiD3BY4=',
  'js/settings-map.js': 'sha256-IrJcS+x4OB4R/f9K9fQ7Tt0Cq4LH7VzeaHO1McweHf4=',
  'js/settings-me.js': 'sha256-WxCyFm3HI+PKg5WuvRjuKe9lfhkaSa4NQLiolsDhtSI=',
  'js/settings-menu.js': 'sha256-BKvrcYY5bWaIIlKvTj9F+Efh87zUQB5NsMxchYZzfx8=',
  'js/settings-parts.js': 'sha256-UWmbVsKuU58zVvmjcH80swI1vL6xFcG4kwuHSG/eoaw=',
  'js/settings-radio.js': 'sha256-AVCT6Reh3Hq7aqsjSieKvO+50md59XYwRA8ZrIYLV0o=',
  'js/settings-safehouse.js': 'sha256-zEFUOFEPkUQgpQbm5l2VoPtscN5yqCK21Wb42qEovjQ=',
  'js/settings-screen.js': 'sha256-ap4qf9PbRxjMlkxyOcmgN7G2HkspaY6iAzobb+r/KEU=',
  'js/shark-screen.js': 'sha256-xzv8wgeUBzut6bRiRTungw6v4ZfHsdmy45IpCq17HYA=',
  'js/shark.js': 'sha256-MP3PrFrrAksXRFav3FWfaDvunPLuMCEq6wTfnQUkdAw=',
  'js/silhouettes.js': 'sha256-jp4M943qFzXpceCeAeU5IKjhReIzwoKItQkQ9NzF+G0=',
  'js/skies.js': 'sha256-ZbRGpAuJH5rIuMoiJBQCAkJxhxlmirafSgNa79iIvW0=',
  'js/spotify.js': 'sha256-s0+LBDDZPh6jwK1g847nH2WI5k/uLAOAGV5AjoFlKPg=',
  'js/status.js': 'sha256-RLNAeYFqxHcfK1LTfJosselV2JniBVUl0n+jT9wb6vE=',
  'js/storage.js': 'sha256-vq0hr6yRgNv0iMDXSEtA0hPR1eepoYqgtZkSbaK6yMo=',
  'js/store.js': 'sha256-wOXx01o2/qjLUE8nxOnLlTV0jA3hjD4EMLGCitsNklo=',
  'js/sun.js': 'sha256-tocqvkq3FDYF0dqNQAIDVPFFqJlWB9jcMhjF8OzKO2o=',
  'js/sunset.js': 'sha256-qBmwP/cME0S2Nqc5PrvhBm/EWPYFsuR8AshFsdTnwPk=',
  'js/swipe.js': 'sha256-hMIQLLwQmvf3jfAH4oL9RoGUTxHDp45qhKWHs5YUcfk=',
  'js/sync.js': 'sha256-tcme620pi4xG7yljW/2WGvBhdc8vJJGhXhAs1mvR6f8=',
  'js/tapes-screen.js': 'sha256-CqJnTlFzX4jhjBDidzmFSlccVrPYUpcEyfvViRYbGW0=',
  'js/titles.js': 'sha256-76VlUooLB5m0h2JlSU1mu2u1S/d3D6bZiqi6LzraA14=',
  'js/tones.js': 'sha256-2miYgypzETk+OLmiThw8F1wTgn7FSsAPYXobL+ys7pM=',
  'js/update.js': 'sha256-WVl3t4RfJzpI7D2+QViYjKjW1HEVR+ZitGPavT2NJYU=',
  'js/wallet.js': 'sha256-8FJQHDsAK4qO0bXMNLDSrJL3zkPMxuuxTK90iZiqirY=',
  'js/wanted-screen.js': 'sha256-LK6tTbTYV7TUY9xsA0XQVljqIMMq0rfUBMiZE7sb8Io=',
  'js/wanted.js': 'sha256-Owf0PiZhq+Uwpoz1c3oz7vlbYZIPU0qxIV94NuUfLZ4=',
  'js/ways.js': 'sha256-4F1XJ2E/ft8XPAeNPHaEZquVjVbiVHcY7jSIkIH6T5M=',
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
