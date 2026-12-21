// A stand-in for Google's services with the real apps-script/Code.gs in it, for code.test.mjs and together.test.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

export const CODE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
export const KEY = 'test-key-0123456789abcdef';
export const TODAY = '2026-12-14';
export const ME = 'Me <me@example.com>';
export const NOW = Date.parse(`${TODAY}T08:00:00Z`);

// `job`: with the "Clock in" mission of every working day. Off, so the other tests don't see it.
// `drive`: false is before I allowed the script to use Google Drive. `cache`: false is when Google's is down.
// `rates`: what frankfurter.app answers, kroner for one of each currency; made up. A currency that isn't there gets a
// 404, and with `s.ratesDown = true` nothing answers. `s.fetched` has every address that was asked.
export function server({ mails = [], now = NOW, job = false, drive = true, cache = true, rates = { EUR: 7.4612, USD: 6.41, GBP: 8.53, SEK: 0.66 } } = {}) {
  const props = new Map([['KEY', KEY]]);
  const userProps = new Map();
  const log = { searches: [], triggers: [], console: [] };
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const storeOf = (map) => ({
    getProperty: (k) => map.get(k) ?? null,
    getProperties: () => Object.fromEntries(map),
    setProperty(k, v) { this.setProperties({ [k]: v }); },
    setProperties: (all) => {
      Object.entries(all).forEach(([k, v]) => {
        assert.ok(Buffer.byteLength(String(v)) <= 9 * 1024, `${k} is over 9 KB`);
        map.set(k, String(v));
      });
      assert.ok([...map].reduce((sum, [k, v]) => sum + Buffer.byteLength(k + v), 0) <= 500 * 1024, 'the store is over 500 KB');
    },
    getKeys: () => [...map.keys()],
    deleteProperty: (k) => map.delete(k),
  });
  const store = storeOf(props);
  const lock = { tryLock: () => true, releaseLock() {} };
  // My Drive also has files that are none of the script's business.
  const files = new Map([['private-folder', { name: 'Taxes' }], ['private-file', { name: 'Passport.pdf' }]]);
  const handle = (id) => {
    assert.ok(files.get(id)?.ours, `touched something in Drive that isn't ours: ${id}`);
    const file = files.get(id);
    return {
      getId: () => id, getName: () => file.name, isTrashed: () => Boolean(file.trashed), setTrashed: (on) => { file.trashed = on; },
      getBlob: () => ({ getBytes: () => file.blob.bytes }), createFile: (blob) => make({ name: blob.name, blob, parent: id }),
      getFiles: () => { const ids = [...files].filter(([, f]) => f.parent === id).map(([key]) => key); return { hasNext: () => ids.length > 0, next: () => handle(ids.shift()) }; },
    };
  };
  const make = (file) => { const id = `drive-id-${files.size}-abcdefghijklmnop`; files.set(id, { ...file, ours: true }); return handle(id); };
  const allowed = (work) => (...args) => { if (!drive) throw new Error('You do not have permission to call DriveApp'); return work(...args); };
  const DriveApp = { createFolder: allowed((name) => make({ name })), getFolderById: allowed(handle), getFileById: allowed(handle) };
  const cached = new Map(); // forgets when its time is over, like the real one
  const scriptCache = {
    get: (k) => (cached.get(k)?.until > now ? cached.get(k).value : null),
    put: (k, value, seconds) => { assert.equal(typeof value, 'string'); assert.ok(seconds <= 21600); cached.set(k, { value, until: now + seconds * 1000 }); },
  };
  const output = (text) => ({ text, setMimeType(type) { this.type = type; return this; } });
  const web = { down: false, fetched: [] };
  const UrlFetchApp = {
    fetch: (url, options) => {
      assert.match(url, /^https:\/\/api\.frankfurter\.app\/latest\?from=[A-Z]{3}&to=DKK$/, 'the script only asks for a rate');
      assert.equal(options.muteHttpExceptions, true);
      web.fetched.push(url);
      if (web.down) throw new Error('Address unavailable');
      const from = new URL(url).searchParams.get('from');
      const rate = rates[from];
      const answer = rate ? { amount: 1, base: from, date: '2026-12-11', rates: { DKK: rate } } : { message: 'not found' };
      return { getResponseCode: () => (rate ? 200 : 404), getContentText: () => JSON.stringify(answer) };
    },
  };
  const context = vm.createContext({
    DriveApp,
    UrlFetchApp,
    Date: FakeDate,
    console: Object.fromEntries(['log', 'warn', 'error'].map((l) => [l, (...a) => log.console.push([l, ...a])])),
    PropertiesService: { getScriptProperties: () => store, getUserProperties: () => storeOf(userProps) },
    CacheService: { getScriptCache: () => { if (!cache) throw new Error('Service unavailable: Cache'); return scriptCache; } },
    LockService: { getScriptLock: () => lock, getUserLock: () => lock },
    ContentService: { createTextOutput: output, MimeType: { JSON: 'json', JAVASCRIPT: 'js' } },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      base64Decode: (text) => Buffer.from(text, 'base64'),
      base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
      // Java bytes are signed
      computeDigest: (algorithm, text, charset) => [...createHash(algorithm).update(text, charset).digest()].map((b) => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      newBlob: (bytes, type, name) => ({ bytes, type, name }),
      formatDate: (date, timeZone, pattern) => (pattern === 'HH:mm'
        ? date.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })
        : date.toLocaleDateString('sv-SE', { timeZone })),
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'Me@example.com' }) },
    GmailApp: {
      getAliases: () => [],
      // Emails with the same `thread` are one conversation, newest conversation first
      search: (query, start, max) => {
        log.searches.push(query);
        const isPromo = query.includes('{category:promotions');
        const ids = [...new Set(mails.filter((m) => Boolean(m.promo) === isPromo).map((m) => m.thread || m.id))];
        return ids.slice(start, start + max).map((id) => ({ getId: () => id }));
      },
      getMessagesForThreads: (threads) => threads.map((t) => mails
        .filter((m) => (m.thread || m.id) === t.getId())
        .map((m) => ({
          getId: () => m.id,
          getFrom: () => m.from,
          getSubject: () => m.subject,
          getPlainBody: () => m.body,
          getDate: () => new Date(`${m.day}T${m.at || '09:00'}:00Z`),
          isDraft: () => false,
          getHeader: (name) => (name === 'List-Unsubscribe' && m.bulk ? '<https://example.com/u>' : ''),
        }))),
    },
    ScriptApp: {
      getProjectTriggers: () => log.triggers,
      deleteTrigger: (t) => log.triggers.splice(log.triggers.indexOf(t), 1),
      newTrigger: (name) => ({ timeBased: () => ({ everyMinutes: (n) => ({ create: () => log.triggers.push({ n, getHandlerFunction: () => name }) }) }) }),
    },
  });
  vm.runInContext(CODE, context);
  if (!job) vm.runInContext('WORK.days = []', context);
  const call = (name, event) => JSON.parse(context[name](event).text);
  return {
    context, props, userProps, log, files, rates,
    get fetched() { return web.fetched; },
    set ratesDown(on) { web.down = on; },
    allowDrive: () => { drive = true; },
    later: (ms) => { now += ms; },
    logged: () => log.console.map(([, text, ...args]) => args.reduce((all, arg) => all.replace('%s', () => arg), String(text))).join('\n'),
    get: (parameter = { key: KEY }) => call('doGet', { parameter }),
    post: (body, parameter = { key: KEY }) => call('doPost', { parameter, postData: { contents: JSON.stringify(body) } }),
    read: (mail) => {
      const found = context.itemFromEmail_({ id: 'x1', from: 'Salon Saks <hej@saks.example>', subject: '', body: '', day: TODAY, ...mail });
      return found.skipped ? null : JSON.parse(JSON.stringify(found)); // plain objects, so deepEqual works
    },
    why: (mail) => context.itemFromEmail_({ id: 'x1', from: 'Robin <robin@example.com>', subject: '', body: '', day: TODAY, ...mail }).skipped,
    // What a conversation comes to: its open mission, or undefined
    thread: (...mails) => {
      const all = mails.map((m, i) => ({ id: `m${i}`, from: 'Alex <alex@example.com>', subject: '', body: '', day: TODAY, at: i, ...m, mine: m.from === ME }));
      const { item } = context.readThread_(all);
      return item ? JSON.parse(JSON.stringify(item)) : undefined;
    },
  };
}
