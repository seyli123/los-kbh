// Tests for sw.js: complete, up to date, and keeping its hands off my missions.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { current, stamped } from '../tools/stamp.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const SITE = 'https://someone.github.io/los-kbh/';

// Runs sw.js with a stand-in for the browser.
function worker() {
  const listeners = {};
  const stores = new Map();
  const fetched = [];
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return { match: async (url) => store.get(url), put: async (url, response) => { store.set(url, response); } };
  };
  const context = vm.createContext({
    URL, Object, Headers, Response, console,
    caches: {
      open, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name),
      match: async (url, { cacheName }) => stores.get(cacheName)?.get(url),
    },
    fetch: async (request) => { fetched.push(request.url || request); return { ok: true, from: 'internet', clone: () => ({ from: 'cache' }) }; },
  });
  context.self = { location: `${SITE}sw.js`, addEventListener: (type, f) => { listeners[type] = f; }, clients: { claim: async () => {} } };
  vm.runInContext(read('sw.js'), context);
  const get = (url, method = 'GET') => {
    let answer = null;
    listeners.fetch({ request: { url, method }, respondWith: (promise) => { answer = promise; } });
    return answer; // null: the service worker leaves it alone
  };
  return { listeners, stores, fetched, get, version: vm.runInContext('VERSION', context) };
}

test('sw.js has the newest files. If not, run: node tools/stamp.mjs', () => {
  assert.ok(current() === stamped(), 'sw.js is behind, so phones would keep the old version. Run: node tools/stamp.mjs');
});

test('everything the app asks for is kept on the phone, so it opens offline', async () => {
  const files = new Set([...current().matchAll(/^  '([^']+)': 'sha256-/gm)].map(([, path]) => path));
  const code = ['index.html', ...readdirSync(new URL('../js/', import.meta.url)).map((f) => `js/${f}`)].map(read).join('\n');
  const { TITLES } = await import('../js/titles.js');
  const images = readdirSync(new URL('../images/titles/', import.meta.url)).map((f) => f.replace(/\.png$/, ''));
  assert.deepEqual(Object.keys(TITLES).sort(), images.sort(), 'each title image has its width in js/titles.js, and the other way round');
  const asked = [...code.matchAll(/['"`(](?:\.\/)?((?:js|css|sounds|images\/titles)\/[\w/-]+\.\w+)['"`)]/g)].map(([, path]) => path);
  assert.ok(asked.length > 5);
  for (const path of [...asked, ...images.map((name) => `images/titles/${name}.png`)]) assert.ok(files.has(path), path);
  for (const [, path] of code.matchAll(/from '\.\/([\w-]+\.js)'/g)) assert.ok(files.has(`js/${path}`), path);
});

test('index.html has no modulepreload, and the libraries match', () => {
  const page = read('index.html');
  // Safari fills those from its memory after a reload, so a new version would start with old files.
  assert.ok(!page.includes('modulepreload'));
  const sw = read('sw.js');
  const fonts = sw.match(/const FONTS = '([^']+)'/)[1];
  const library = sw.match(/const MAP_LIBRARY = '([^']+)'/)[1];
  assert.ok(page.includes(`href="${fonts}"`));
  for (const type of ['js', 'css']) assert.ok(read('js/map.js').includes(`'${library}.${type}'`));
});

test('never touches the script, the address lookup or the streets', () => {
  const { get } = worker();
  for (const url of [
    'https://script.google.com/macros/s/made-up/exec?key=test&done=mail-1.350.1765500000',
    'https://script.googleusercontent.com/macros/echo?user_content_key=x',
    'https://photon.komoot.io/api/?q=Eksempelvej+1',
    'https://nominatim.openstreetmap.org/search?q=Eksempelvej+1',
    'https://tiles.openfreemap.org/planet',
    `${SITE}README.md`,
    'https://someone.github.io/another-site/js/app.js',
  ]) assert.equal(get(url), null, url);
  assert.equal(get(SITE, 'POST'), null);
});

test('serves the app from its own version, and from the internet if it is gone', async () => {
  const { get, stores, version, fetched } = worker();
  const file = (text) => ({ body: text, status: 200, headers: new Headers({ 'cache-control': 'max-age=600', 'content-encoding': 'gzip' }) });
  stores.set(version, new Map([[SITE, file('page')], [`${SITE}js/app.js`, file('app')]]));
  const text = async (url) => (await get(url)).text();
  assert.equal(await text(SITE), 'page');
  assert.equal(await text(`${SITE}index.html`), 'page');
  assert.equal(await text(`${SITE}?sw`), 'page');
  assert.equal(await text(`${SITE}js/app.js`), 'app');
  // Or Safari keeps using its own copy of the old version.
  const { headers } = await get(`${SITE}js/app.js`);
  assert.deepEqual([headers.get('cache-control'), headers.get('content-encoding')], ['no-cache', null]);
  assert.deepEqual(fetched, []);
  assert.equal((await get(`${SITE}js/map.js`)).from, 'internet');
});

test('keeps a font after using it once', async () => {
  const { get, fetched } = worker();
  const url = 'https://fonts.gstatic.com/s/anton/v27/made-up.woff2';
  assert.equal((await get(url)).from, 'internet');
  assert.equal((await get(url)).from, 'cache');
  assert.deepEqual(fetched, [url]);
});

test('removes old versions, and only its own', async () => {
  const { listeners, stores, version } = worker();
  const libraries = read('sw.js').match(/const LIBRARIES = '([^']+)'/)[1];
  for (const name of ['missions-app-old', version, 'missions-libraries-v1', libraries, 'another-site']) stores.set(name, new Map());
  await new Promise((done) => listeners.activate({ waitUntil: (promise) => promise.then(done) }));
  assert.deepEqual([...stores.keys()], [version, libraries, 'another-site']);
});
