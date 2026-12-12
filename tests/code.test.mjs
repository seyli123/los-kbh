// Tests for apps-script/Code.gs, with stand-ins for Google's services.
// Run: node --test tests/*.test.mjs
// Every email, name and code here is made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const CODE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const KEY = 'test-key-0123456789abcdef';
const TODAY = '2026-12-14';
const NOW = Date.parse(`${TODAY}T08:00:00Z`);

function server({ mails = [], geocode = () => [], google = () => [], now = NOW } = {}) {
  const props = new Map([['KEY', KEY]]);
  const log = { fetched: [], google: [], slept: 0, searches: [], triggers: [], console: [] };
  class FakeDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const store = {
    getProperty: (k) => props.get(k) ?? null,
    getProperties: () => Object.fromEntries(props),
    setProperty: (k, v) => store.setProperties({ [k]: v }),
    setProperties: (all) => Object.entries(all).forEach(([k, v]) => {
      assert.ok(Buffer.byteLength(String(v)) <= 9 * 1024, `${k} is over 9 KB`);
      props.set(k, String(v));
    }),
    deleteProperty: (k) => props.delete(k),
  };
  const lock = { tryLock: () => true, releaseLock() {} };
  const output = (text) => ({ text, setMimeType(type) { this.type = type; return this; } });
  const context = vm.createContext({
    Date: FakeDate,
    console: Object.fromEntries(['log', 'warn', 'error'].map((l) => [l, (...a) => log.console.push([l, ...a])])),
    PropertiesService: { getScriptProperties: () => store },
    LockService: { getScriptLock: () => lock, getUserLock: () => lock },
    ContentService: { createTextOutput: output, MimeType: { JSON: 'json', JAVASCRIPT: 'js' } },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      sleep: (ms) => { log.slept += ms; },
      formatDate: (date, timeZone, pattern) => (pattern === 'HH:mm'
        ? date.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })
        : date.toLocaleDateString('sv-SE', { timeZone })),
    },
    GmailApp: {
      search: (query, start, max) => { log.searches.push(query); return mails.slice(start, start + max); },
      getMessagesForThreads: (threads) => threads.map((m) => [{
        getId: () => m.id,
        getFrom: () => m.from,
        getSubject: () => m.subject,
        getPlainBody: () => m.body,
        getDate: () => new Date(`${m.day}T09:00:00Z`),
      }]),
    },
    UrlFetchApp: {
      fetch: (url, options) => {
        log.fetched.push({ url, options });
        const result = geocode(new URL(url).searchParams.get('q'));
        return {
          getResponseCode: () => (typeof result === 'number' ? result : 200),
          getContentText: () => JSON.stringify({ features: result }),
        };
      },
    },
    Maps: {
      newGeocoder: () => {
        const geocoder = {
          setRegion: (region) => { assert.equal(region, 'dk'); return geocoder; },
          setLanguage: () => geocoder,
          setBounds: (south, west, north, east) => { assert.ok(south < north && north > 50 && west < east && east < 20); return geocoder; },
          geocode: (q) => {
            log.google.push(q);
            const results = google(q);
            if (results instanceof Error) throw results;
            return { status: results.length ? 'OK' : 'ZERO_RESULTS', results };
          },
        };
        return geocoder;
      },
    },
    ScriptApp: {
      getProjectTriggers: () => log.triggers,
      deleteTrigger: (t) => log.triggers.splice(log.triggers.indexOf(t), 1),
      newTrigger: (name) => ({ timeBased: () => ({ everyMinutes: (n) => ({ create: () => log.triggers.push({ n, getHandlerFunction: () => name }) }) }) }),
    },
  });
  vm.runInContext(CODE, context);
  const call = (name, event) => JSON.parse(context[name](event).text);
  return {
    context, props, log,
    get: (parameter = { key: KEY }) => call('doGet', { parameter }),
    post: (body, parameter = { key: KEY }) => call('doPost', { parameter, postData: { contents: JSON.stringify(body) } }),
    read: (mail) => {
      const found = context.itemFromEmail_({ id: 'x1', from: 'Salon Saks <hej@saks.example>', subject: '', body: '', day: TODAY, ...mail });
      return found.skipped ? null : JSON.parse(JSON.stringify(found)); // plain objects, so deepEqual works
    },
    why: (mail) => context.itemFromEmail_({ id: 'x1', from: 'Robin <robin@example.com>', subject: '', body: '', day: TODAY, ...mail }).skipped,
  };
}

const has = (actual, expected) => {
  assert.ok(actual, 'nothing was found');
  for (const [k, v] of Object.entries(expected)) assert.deepEqual(actual[k], v, `${k}: ${JSON.stringify(actual[k])}`);
};

// Answers in the shape of Photon and of Google's geocoder
const photon = (street, housenumber, postcode, more = {}) => ({
  geometry: { coordinates: [12.544427, 55.692507] },
  properties: { countrycode: 'DK', street, housenumber, postcode, ...more },
});
const google = (route, number, postcode, more = {}) => ({
  types: ['street_address'],
  geometry: { location: { lat: 55.7, lng: 12.6 } },
  address_components: [['route', route], ['street_number', number], ['postal_code', postcode], ['country', 'Danmark', 'DK']]
    .filter(([, name]) => name).map(([type, long_name, short_name = long_name]) => ({ types: [type, 'political'], long_name, short_name })),
  ...more,
});

/* ---------- The key ---------- */

test('rejects a wrong or missing key and gives nothing away', () => {
  const s = server();
  const no = { ok: false, error: 'unauthorized' };
  assert.deepEqual(s.get({}), no);
  assert.deepEqual(s.get({ key: 'nope' }), no);
  assert.deepEqual(s.post({ reminders: [{ title: 'x' }] }, {}), no);
  assert.equal(s.props.size, 1, 'a rejected POST stores nothing');
  assert.equal(s.context.doGet(undefined).text, JSON.stringify(no));
  s.props.delete('KEY');
  assert.deepEqual(s.get({ key: '' }), no);
  assert.deepEqual(s.get({ key: 'null' }), no);
});

test('answers JSONP, but only to a plain callback name', () => {
  const s = server();
  const good = s.context.doGet({ parameter: { key: KEY, callback: 'missions_1' } });
  assert.equal(good.type, 'js');
  assert.match(good.text, /^missions_1\(\{"ok":true.*\}\);$/);
  const bad = s.context.doGet({ parameter: { key: KEY, callback: 'alert(1)//' } });
  assert.equal(bad.type, 'json');
});

test('setup makes a key and exactly one trigger, and keeps an existing key', () => {
  const s = server();
  s.context.setup();
  s.context.setup();
  assert.equal(s.props.get('KEY'), KEY);
  assert.equal(s.log.triggers.length, 1);
  assert.equal(s.log.triggers[0].n, 30);
  s.props.delete('KEY');
  s.context.setup();
  assert.match(s.props.get('KEY'), /^[0-9a-f]{40}$/);
});

/* ---------- Reminders and events ---------- */

test('turns reminders and events into missions', () => {
  const s = server({ geocode: (q) => (q.startsWith('Jægersborggade') ? [photon('Jægersborggade', '20', '2200')] : []) });
  s.post({
    reminders: [
      { title: 'Clean the kitchen', due: '2026-12-12' },
      { title: 'Vasketøj', due: '2026-12-14T00:00:00+01:00' },
      { title: 'Next week', due: '2026-12-21' },
      { title: 'Already done', due: '2026-12-14', completed: 'Yes' },
      { title: 'Køb mælk' },
    ],
    events: [
      { title: 'Haircut', start: '2026-12-14T13:30:00+01:00', end: '2026-12-14T14:15:00+01:00', location: 'Salon Saks\nJægersborggade 20, st. tv.\n2200 København N\nDanmark' },
      { title: 'Team sync', start: '2026-12-14T08:00:00Z', end: '2026-12-14T11:00:00Z', location: 'https://meet.example.com/a' },
      { title: 'Tomorrow', start: '2026-12-15T10:00:00+01:00' },
    ],
  });
  const { date, missions } = s.get();
  const find = (title) => missions.find((m) => m.title === title);
  assert.equal(date, TODAY);
  assert.deepEqual(missions.map((m) => m.title).sort(), ['Clean the kitchen', 'Haircut', 'Køb mælk', 'Team sync', 'Vasketøj']);
  has(find('Clean the kitchen'), { category: 'home', overdue: true, chapter: 'heat', cost: 'Free', dueDate: '2026-12-12' });
  has(find('Vasketøj'), { category: 'laundry', overdue: false, time: null, chapter: 'anytime' });
  has(find('Køb mælk'), { category: 'groceries', dueDate: null, overdue: false });
  has(find('Haircut'), { category: 'barber', time: '13:30', chapter: 'afternoon', area: 'Nørrebro', lat: 55.69251, lng: 12.54443, overdue: false, source: 'calendar' });
  has(find('Team sync'), { category: 'work', time: '09:00', place: 'Online', lat: null, bonus: 200 });
});

test('an appointment that has passed is not overdue', () => {
  const s = server({ now: Date.parse(`${TODAY}T20:00:00Z`) });
  s.post({ events: [{ title: 'Dentist', start: `${TODAY}T09:00` }] });
  has(s.get().missions[0], { overdue: false, chapter: 'morning' });
});

test('ids stay the same between syncs, and change with the date', () => {
  const s = server();
  const id = (due) => { s.post({ reminders: [{ title: 'Laundry', due }] }); return s.get().missions[0].id; };
  assert.equal(id('2026-12-14'), id('2026-12-14T00:00:00+01:00'));
  assert.notEqual(id('2026-12-14'), id('2026-12-07'));
});

test('copes with the odd lists that Shortcuts sends', () => {
  const s = server();
  const count = (reminders) => { s.post({ reminders }); return s.get().missions.length; };
  assert.equal(count([[{ title: 'A' }, { title: 'B' }]]), 2);
  assert.equal(count({ title: 'A' }), 1);
  assert.equal(count('{"title":"A"}\n{"title":"B"}'), 2);
  assert.equal(count(['{"title":"A"}']), 1);
  assert.equal(count(''), 0);
  assert.equal(count([null, 5, 'text', {}]), 0);
});

test('a POST keeps the list it does not mention', () => {
  const s = server();
  s.post({ reminders: [{ title: 'A' }] });
  s.post({ events: [{ title: 'B', start: TODAY }] });
  assert.equal(s.get().missions.length, 2);
});

test('big lists fit in Script Properties and survive the round trip', () => {
  const s = server();
  const reminders = Array.from({ length: 250 }, (_, i) => ({ title: `Ærinde ${i} 🧺€`, notes: 'æøå🧺€'.repeat(80) }));
  s.post({ reminders });
  const { missions } = s.get();
  assert.equal(missions.length, 200);
  assert.equal(missions[7].title, 'Ærinde 7 🧺€');
  const total = [...s.props].reduce((n, [k, v]) => n + Buffer.byteLength(k + v), 0);
  assert.ok(total < 450 * 1024, `${total} bytes`);
  s.post({ reminders: [] });
  assert.ok(s.props.size < 10, 'old pieces are removed');
});

/* ---------- Emails ---------- */

test('reads a haircut email from a person', () => {
  has(server().read({
    from: 'Alex <alex@example.com>',
    subject: 'Haircut on Thursday',
    body: 'Hi!\nSee you Thursday 17 December at 13:30.\nThe address is Jægersborggade 20, 2200 København N.\nIt is 350 kr.\n\nAlex',
  }), { kind: 'appointment', category: 'barber', title: 'Haircut at Alex', date: '2026-12-17', time: '13:30', place: 'Alex, Jægersborggade 20, 2200 København N', area: 'Nørrebro', cost: '≈ 350 kr' });
});

test('reads a Danish dentist confirmation and ignores the cancellation rules', () => {
  has(server().read({
    from: '"Tandlægerne Trianglen" <no-reply@tand.example>',
    subject: 'Bekræftelse af din tid',
    body: 'Kære patient\nAfbud skal ske senest 17. december kl. 12.00, ellers opkræves et gebyr på 250 kr.\nHvis tiden er aflyst af os, får du besked.\nDato: 18. december 2026\nTidspunkt: kl. 9.15\nAdresse: Østerbrogade 34, 1. sal, 2100 København Ø\nPris: 1.249,50 kr.',
  }), { category: 'health', title: 'Dentist at Tandlægerne Trianglen', date: '2026-12-18', time: '09:15', area: 'Østerbro', cost: '≈ 1.250 kr', cancels: undefined });
});

test('reads the business from the subject when a booking platform sends it', () => {
  has(server().read({
    from: 'Booking <noreply@platform.example>',
    subject: 'Din tid hos Klip & Krøl er bekræftet',
    body: 'Herreklip\n17/12/2026 14:00',
  }), { category: 'barber', title: 'Haircut at Klip & Krøl', date: '2026-12-17', time: '14:00' });
});

test('understands other dates and times', () => {
  const when = (body) => { const i = server().read({ subject: 'Booking confirmation: haircut', body }); return i && `${i.date} ${i.time}`; };
  assert.equal(when('December 17, 2026 at 2:30 PM'), '2026-12-17 14:30');
  assert.equal(when('Thursday, Dec 17th, 9 am'), '2026-12-17 09:00');
  assert.equal(when('torsdag d. 17. dec. kl. 14'), '2026-12-17 14:00');
  assert.equal(when('i morgen kl. 10.30'), '2026-12-15 10:30');
  assert.equal(when('Kl. 10.30 den 5. januar'), '2027-01-05 10:30');
  assert.equal(when('2026-12-17 08:05'), '2026-12-17 08:05');
  assert.equal(when('We are open 24/7. Call 12:00'), null);
  assert.equal(when('You were here on 1 December at 13:00'), null);
});

test('reads parcels once they are ready', () => {
  const s = server();
  has(s.read({
    from: 'Pakkeposten <info@pakkeposten.example>',
    subject: 'Din pakke fra Nordisk Uld er klar til afhentning',
    body: 'Hent den hos Kiosken, Nørrebrogade 160, 2200 København N.\nAfhentningskode: 4821\nSidste dag er 20. december.\nHvis pakken ikke er afhentet inden da, bliver den sendt retur.',
  }), { kind: 'parcel', category: 'parcel', title: 'Grab the Nordisk Uld parcel', date: '2026-12-20', tip: 'Pickup code: 4821', area: 'Nørrebro', cancels: undefined });
  assert.equal(s.read({ subject: 'Din pakke er på vej', body: 'Når din pakke er klar til afhentning, sender vi en kode.' }), null);
  has(s.read({ subject: 'Your parcel has been collected', body: '' }), { cancels: true, kind: 'parcel' });
});

test('reads unpaid bills and skips paid ones', () => {
  const s = server();
  const bill = (subject, body) => s.read({ from: 'Byens Strøm A/S <faktura@stroem.example>', subject, body });
  has(bill('Din elregning', 'Moms 128,40 kr\nBeløb at betale: 642,00 kr.\nForfaldsdato: 18-12-2026\nHvis du allerede er betalt op, se bort fra denne mail.\nTilmeld dig Betalingsservice i din bank.'),
    { kind: 'bill', category: 'bill', title: 'Pay Byens Strøm', cost: '642 kr', date: '2026-12-18' });
  has(bill('Invoice 1042', 'Amount due: DKK 1,249.00\nDue date: December 20, 2026'), { cost: '1.249 kr', date: '2026-12-20' });
  assert.equal(bill('Faktura', 'Beløb: 642 kr. Forfald 18. december. Beløbet trækkes automatisk.'), null);
  assert.equal(bill('Kvittering', 'Faktura 12, at betale 0 kr, 642 kr'), null);
  assert.equal(bill('Nyt fra os', 'Se din beregning. 642 kr at betale'), null);
});

test('leaves ordinary email alone', () => {
  const s = server();
  const ignored = [
    ['Weekend?', 'Shall we meet on 19 December at 18:00? Bring wine, 100 kr max.'],
    ['Your login code', 'Your code is 482913. It expires at 12:30.'],
    ['Invitation: Haircut @ Thu 17 Dec 2026 13:30', 'Haircut 17 December 2026 13:30'],
    ['Nyhedsbrev', 'Ny åbningstid fra 20. december kl. 10.00'],
    ['', ''],
  ];
  ignored.forEach(([subject, body]) => assert.equal(s.read({ from: 'Robin <robin@example.com>', subject, body }), null, subject));
});

test('stays fast on hostile text', () => {
  const s = server();
  const nasty = ['A', 'A.', 'A ', 'Aa ', '1', '1.', '1,', '1/', 'kr ', 'kl ', '14 dec ', 'pakke ', 'hvis ', ' ', '\n', 'tid ', 'code ', 'A1 ', "A'"];
  for (const piece of nasty) {
    const body = `booking faktura forfald ordre ${piece.repeat(20000)}`;
    const start = performance.now();
    s.read({ subject: piece.repeat(200), body });
    const ms = performance.now() - start;
    assert.ok(ms < 1500, `${JSON.stringify(piece)} took ${Math.round(ms)} ms`);
  }
});

test('keeps no links or control characters, and cuts long text', () => {
  const s = server();
  s.post({ reminders: [{ title: `A\u0000‮${'b'.repeat(500)}`, notes: 'https://example.com/x\nReal note' }] });
  const [m] = s.get().missions;
  assert.ok(m.title.length <= 70 && !/[\u0000‮]/.test(m.title));
  assert.equal(m.tip, 'Real note');
});

test('says why an email is skipped', () => {
  const s = server();
  const why = (subject, body = '') => s.why({ subject, body });
  assert.match(why('Hi there', 'How are you?'), /^no words for/);
  assert.match(why('Din pakke er på vej', 'Vi skriver, når din pakke er klar til afhentning.'), /ready later/);
  assert.match(why('Your order', 'Thanks for your order.'), /not say it is ready/);
  assert.match(why('Faktura', 'Beløb: 100 kr.'), /still has to be paid/);
  assert.match(why('Faktura', 'Forfald 20. december. At betale: 100 EUR'), /no amount in kr/);
  assert.match(why('Faktura', 'Beløb 100 kr. Beløbet trækkes automatisk.'), /paid automatically/);
  assert.match(why('Din tid hos frisøren', 'Vi ses 18. december.'), /barber\): found 2026-12-18, but no coming date with a time/);
  assert.match(why('Din tid hos frisøren', 'Vi ses.'), /no date found/);
  assert.match(why('Hello', 'Please confirm your email address.'), /booking word/);
  assert.match(why('Invitation: Haircut @ Thu', ''), /calendar invitation/);
});

/* ---------- From inbox to mission list ---------- */

const booking = (id, day, extra = {}) => ({
  id, day, from: 'Salon Saks <hej@saks.example>', subject: 'Bekræftelse: frisør',
  body: '14. december 2026 kl. 13.30\nJægersborggade 20, 2200 København N\nPris: 350 kr', ...extra,
});

test('merges the calendar, a confirmation and its reminder into one mission', () => {
  const s = server({ mails: [booking('b', '2026-12-13', { subject: 'Påmindelse: frisør' }), booking('a', '2026-12-10')] });
  s.context.refresh();
  const before = s.get().missions;
  assert.equal(before.length, 1);
  has(before[0], { id: 'mail-a', aliases: ['mail-b'] });
  s.post({ events: [{ title: 'Klippetid', start: `${TODAY}T13:30` }] });
  const after = s.get().missions;
  assert.equal(after.length, 1);
  has(after[0], { title: 'Klippetid', aliases: ['mail-a', 'mail-b'], cost: '≈ 350 kr', area: 'Nørrebro' });
});

test('a cancellation removes the appointment, a new time replaces it', () => {
  const cancel = booking('c', '2026-12-12', { subject: 'Din tid er aflyst', body: 'Frisør 14. december 2026 kl. 13.30 er aflyst.' });
  const gone = server({ mails: [booking('a', '2026-12-10'), cancel] });
  gone.context.refresh();
  assert.equal(gone.get().missions.length, 0);

  const move = booking('m', '2026-12-12', { subject: 'Ny tid hos frisøren', body: '14. december 2026 kl. 15.00' });
  const moved = server({ mails: [booking('a', '2026-12-10'), move] });
  moved.context.refresh();
  assert.deepEqual(moved.get().missions.map((m) => m.time), ['15:00']);
});

test('shows bills a week ahead, then as overdue, then not at all', () => {
  const mails = [{ id: 'f', day: '2026-12-05', from: 'Strøm <f@stroem.example>', subject: 'Faktura', body: 'At betale: 642 kr. Forfald: 20. december 2026' }];
  const on = (day) => {
    const s = server({ mails, now: Date.parse(`${day}T08:00:00Z`) });
    const item = s.read({ ...mails[0] });
    return JSON.parse(JSON.stringify(s.context.buildMissions_({ shortcut: { reminders: [], events: [] }, mail: { items: [item] }, places: {} }, day)));
  };
  assert.equal(on('2026-12-10').length, 0);
  has(on('2026-12-14')[0], { overdue: false, chapter: 'anytime', dueDate: '2026-12-20' });
  has(on('2026-12-22')[0], { overdue: true, chapter: 'heat' });
  assert.equal(on('2027-02-01').length, 0);
});

test('scans 14 days first, and only new mail after that', () => {
  const s = server();
  s.context.refresh();
  s.context.refresh();
  const [first, second] = s.log.searches.map((q) => Number(q.match(/after:(\d+)/)[1]));
  assert.equal(first, NOW / 1000 - 14 * 86400);
  assert.equal(second, NOW / 1000 - 6 * 3600);
  assert.match(s.log.searches[0], /-category:promotions -category:social/);
});

test('explainEmails logs every email and changes nothing', () => {
  const s = server({ mails: [
    booking('a', '2026-12-10'),
    { id: 'o', day: '2026-12-09', from: 'Salon Saks <hej@saks.example>', subject: 'Frisør 100% klar', body: '11. december kl. 12' },
    { id: 'n', day: '2026-12-11', from: 'Robin <robin@example.com>', subject: 'Weekend?', body: 'Hi' },
    { ...booking('x', '2026-12-12'), from: 'Salon Saks <hej@saks.example>', subject: 'Din tid er aflyst' },
  ] });
  const before = JSON.stringify([...s.props]);
  s.context.explainEmails();
  assert.equal(JSON.stringify([...s.props]), before);
  assert.equal(s.log.fetched.length, 0);
  const log = s.log.console.map(([, ...args]) => args.join(' ')).join('\n');
  assert.match(log, /2026-12-10 {2}"Bekræftelse: frisør"\n {4}from Salon Saks <hej@saks\.example>\n {4}TAKEN: Haircut at Salon Saks \(barber, 2026-12-14, 13:30/);
  assert.match(log, /"Frisør 100% klar"[^"]+TAKEN[^"]+It is over/);
  assert.match(log, /"Weekend\?"[^"]+SKIPPED: no words/);
  assert.match(log, /"Din tid er aflyst"[^"]+TAKEN as a cancelled/);
  assert.match(log, /4 3 1/);
});

test('checkSetup reports both lookup services', () => {
  const s = server({ geocode: () => 403, google: () => [google('Rådhuspladsen', '1', '1550')] });
  s.context.checkSetup();
  const log = s.log.console.map((line) => line.join(' ')).join('\n');
  assert.match(log, /error .*Photon Photon answered 403/);
  assert.match(log, /Google OK \(55\.7, 12\.6, Vesterbro\)/);
});

test('one broken email does not stop the rest', () => {
  const s = server({ mails: [{ ...booking('x', '2026-12-10'), from: null, subject: null, body: null }, booking('a', '2026-12-10')] });
  s.context.refresh();
  assert.equal(s.get().missions.length, 1);
});

/* ---------- Addresses ---------- */

const day = (location, i) => ({ title: `E${i}`, start: TODAY, location });

test('looks addresses up once, slowly, and never sends the errand', () => {
  const s = server({ geocode: (q) => (q.includes('Jægers') ? [photon('Jægersborggade', '20', '2200')] : []) });
  s.post({ events: ['Jægersborggade 20, 2200 København N', 'Nowhere 1, 2200 København N', 'Vesterbrogade 100', 'Købmagergade 30, 1150 København K'].map(day) });
  assert.equal(s.log.fetched.length, 3, 'a sync looks up 3 at most');
  assert.ok(s.log.slept >= 2 * 1000);
  s.context.refresh();
  s.context.refresh();
  assert.equal(s.log.fetched.length, 4, 'hits and misses are both cached');
  assert.equal(s.log.google.length, 3, 'Google is only asked what Photon does not know');
  assert.doesNotMatch(s.log.fetched[0].url, /bbox/);
  assert.match(s.log.fetched[2].url, /bbox=12.2%2C55.5%2C12.75%2C55.85/);
  assert.ok(s.log.fetched.every(({ url }) => !/E\d/.test(new URL(url).searchParams.get('q'))), 'titles are not sent');
});

test('only accepts the street it asked for', () => {
  const find = (query, photonHits, googleHits = []) => {
    const hit = server({ geocode: () => photonHits, google: () => googleHits }).context.lookUp_(query, TODAY);
    return hit.lat ? `${hit.lat} ${hit.area}` : 'missed';
  };
  const address = 'Jægersborggade 20, 2200 København N';
  assert.equal(find(address, [photon('Nørrebrogade', '20', '2200'), photon('Jægersborggade', '20', '2200')]), '55.69251 Nørrebro');
  assert.equal(find(address, [photon('Tagensvej', '18', '2200', { name: 'A college' })]), 'missed');
  assert.equal(find(address, [photon('Jægersborggade', '20', '8000')]), 'missed', 'another city');
  assert.equal(find(address, [photon('Jægersborggade', '20', '2200', { countrycode: 'SE' })]), 'missed');
  assert.equal(find('Gl. Kongevej 100 B, 1850 Frederiksberg C', [photon('Gammel Kongevej', '100', '1850')]), '55.69251 Frederiksberg');
  // The house is missing: Google first, then the street itself
  assert.equal(find(address, [photon('Jægersborggade', undefined, '2200')], [google('Jægersborggade', '20', '2200')]), '55.7 Nørrebro');
  assert.equal(find(address, [photon('Jægersborggade', undefined, '2200')]), '55.69251 Nørrebro');
  assert.equal(find(address, [], [google('Andengade', '20', '2200', { partial_match: true })]), 'missed');
  // Places by name
  assert.equal(find('Rigshospitalet', [photon('Blegdamsvej', undefined, '2100', { name: 'Rigshospitalet' })]), '55.69251 Østerbro');
  assert.equal(find('Salon Saks', [photon('Andengade', undefined, '2100', { name: 'Salon Andet' })], [google(null, null, null, { types: ['locality'] })]), 'missed');
  assert.equal(find('Salon Saks', [], [google('Andengade', '1', '2100', { types: ['establishment'] })]), '55.7 Østerbro');
});

test('falls back to Google when Photon fails, and asks Google again after 30 days', () => {
  const answers = { geocode: () => 403, google: (q) => (q.includes('Vester') ? [google('Vesterbrogade', '100', '1620')] : []) };
  const s = server(answers);
  s.post({ events: ['Vesterbrogade 100', 'Nowhere 1, 2200 København N'].map(day) });
  assert.equal(s.log.fetched.length, 1, 'Photon is left alone after one failure');
  assert.deepEqual(s.log.google, ['Vesterbrogade 100', 'Nowhere 1, 2200 København N']);
  has(s.get().missions[0], { lat: 55.7, lng: 12.6, area: 'Vesterbro' });
  const places = JSON.parse(s.props.get('places.0'));
  assert.equal(places['vesterbrogade 100'].until, '2027-01-13');
  assert.equal(places['nowhere 1, 2200 københavn n'].missed, '2026-12-01', 'tried again tomorrow');
});

test('missions still work when both services refuse', () => {
  const s = server({ geocode: () => 629, google: () => new Error('Service invoked too many times for one day') });
  s.post({ events: ['Jægersborggade 20', 'Vesterbrogade 100'].map(day) });
  assert.equal(s.log.google.length, 1, 'it stops at the first failure');
  assert.equal(s.get().missions.length, 2);
  s.context.refresh();
  assert.equal(s.log.google.length, 2, 'and tries again later');
});

test('finds Danish addresses in running text', () => {
  const find = (text) => server().context.findAddress_(text)?.text ?? null;
  assert.equal(find('Vi ses hos Salon Saks Jægersborggade 20, kld. tv., 2200 København N Tlf. 12'), 'Jægersborggade 20, 2200 København N');
  assert.equal(find('Gammel Kongevej 100 B, 2. th, 1850 Frederiksberg C'), 'Gammel Kongevej 100 B, 1850 Frederiksberg C');
  assert.equal(find('H.C. Andersens Boulevard 2, 1553 København V'), 'H.C. Andersens Boulevard 2, 1553 København V');
  assert.equal(find('Mød op på Islands Brygge 43'), 'Islands Brygge 43');
  assert.equal(find('On December 14, 2026 Kl 13'), null);
  assert.equal(find('Order 123 was shipped'), null);
});
