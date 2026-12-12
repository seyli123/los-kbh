/**
 * Missions: the mission server. Paste this whole file into script.google.com.
 * Setup steps are in SETUP.md, section 2.
 *
 * Functions to run by hand, from the menu at the top of the editor:
 *   setup               Creates the secret key and the 30-minute trigger. Run this first.
 *   checkSetup          Tests every part and logs what works.
 *   explainEmails       Logs every email of the last 14 days: taken or skipped, and why.
 *   addTestMissions     Adds made-up missions, as if the iOS Shortcut had sent them.
 *   removeTestMissions  Removes them again.
 *
 * Everything else ends in "_", which hides it from that menu.
 * The secret key lives in Script Properties. Never write it in this file.
 */

/* ========== Settings ========== */

const TZ = 'Europe/Copenhagen';
const MAIL_DAYS = 14;             // how far back the first email scan goes
const MAIL_MAX_THREADS = 200;     // per scan
const BILL_DAYS_AHEAD = 7;        // show a bill this many days before it is due
const BILL_DAYS_AFTER = 30;       // forget an overdue bill after this long
const PARCEL_DAYS = 14;           // forget a parcel without a deadline after this long
const MAX_ITEMS = 200;            // per list, so it fits in Script Properties
const MAX_PLACES = 400;           // cached addresses

// Raise this after changing the email rules, so the last 14 days are read again.
const RULES_VERSION = 1;

// Addresses are looked up with Photon (OpenStreetMap data), and with Google's own
// geocoder when Photon fails or doesn't know the address. Neither needs a key.
// Nominatim can't be used: it refuses requests from Apps Script.
const LOOKUP = {
  photon: 'https://photon.komoot.io/api/',
  center: { lat: 55.68, lng: 12.57 },
  box: { south: 55.50, west: 12.20, north: 55.85, east: 12.75 }, // greater Copenhagen
  gapMs: 1100,          // at most 1 address a second
  perRefresh: 20,       // new addresses per 30 minutes
  perSync: 3,           // and per sync from the phone, so that stays quick
  retryMissAfterDays: 14,
  keepGoogleDays: 30,   // Google doesn't allow keeping its results for longer
};

/* ========== Keyword rules ========== */

// The first rule that matches wins, so the order matters. A word matches at the
// start of a word ("tandlæge" also finds "tandlægetid"). End it with "$" to match
// the whole word only. The names are the categories in js/config.js.
const CATEGORY_RULES = [
  ['bill', ['regning', 'elregning', 'varmeregning', 'vandregning', 'telefonregning', 'faktura', 'invoice', 'bill$', 'bills$', 'betal', 'pay$', 'husleje', 'rent$', 'indbetaling', 'opkrævning', 'rykker$']],
  ['laundry', ['vasketøj', 'tøjvask', 'vaske tøj', 'vask tøj', 'vasketid', 'vaskeri', 'laundry', 'laundromat', 'renseri', 'dry clean', 'dry-clean']],
  ['parcel', ['hent pakke', 'hente pakke', 'pakke fra', 'pakken', 'pakkeshop', 'pakkeboks', 'parcel', 'package$', 'postnord', 'gls$', 'afhentning', 'pickup$']],
  ['barber', ['frisør', 'haircut', 'hairdresser', 'barber', 'klipning', 'herreklip', 'dameklip', 'klippetid', 'klippes', 'hair$', 'salon$']],
  ['health', ['tandlæge', 'tandklinik', 'tandeftersyn', 'tandrens', 'dentist', 'dental', 'læge', 'øjenlæge', 'speciallæge', 'doctor', 'doktor', 'klinik', 'clinic', 'fysioterap', 'physio', 'psykolog', 'hospital', 'vaccin', 'blodprøve', 'blood test', 'optiker', 'optician']],
  ['gym', ['gym$', 'fitness', 'træning', 'træne', 'workout', 'crossfit', 'yoga', 'pilates', 'svømning', 'svømme', 'swim', 'leg day', 'padel', 'løbetur']],
  ['clothes', ['jakke', 'jacket', 'tøj', 'sko$', 'shoes', 'bukser', 'kjole', 'skjorte', 'shirt', 'clothes', 'skrædder', 'tailor']],
  ['groceries', ['supermarked', 'supermarket', 'grocer', 'indkøb', 'købe ind', 'køb ind', 'handle ind', 'netto$', 'føtex', 'rema$', 'rema 1000', 'lidl', 'kvickly', 'meny$', 'mælk', 'milk']],
  ['home', ['rengør', 'gøre rent', 'gør rent', 'ryd op', 'rydde op', 'oprydning', 'støvsug', 'clean', 'vacuum', 'opvask', 'dishes', 'skrald', 'affald', 'trash', 'køkken', 'kitchen', 'vande blomster', 'vand blomster', 'water the plants']],
  ['work', ['møde', 'meeting', 'standup', 'stand-up', 'sync$', '1:1', 'workshop', 'kontor', 'office', 'arbejde', 'work$', 'interview', 'deadline']],
];

const TIPS = {
  barber: 'Save a photo of the cut you want.',
  health: 'Bring your health card.',
  clothes: 'Try it on before you leave the shop.',
  groceries: 'Bring bags and the empty bottles for pant.',
  parcel: 'Bring the pickup code and your ID.',
  work: 'Have one update ready and keep it short.',
  gym: 'Pack a towel and a padlock.',
  laundry: 'Bring detergent and a bag for the clean stuff.',
  home: 'Put some music on. It goes faster.',
  bill: 'Check the sender, then pay from your banking app.',
  other: null,
};

const FREE = ['home', 'work'];

/**
 * THE AI HOOK. An AI categoriser (such as the Gemini API's free tier) can take
 * over here. Swap either function for one with the same input and output.
 *
 *   category(text)  returns a category name, or "other"
 *   email(mail)     gets { id, from, subject, body, day: "YYYY-MM-DD" } and returns
 *                   an item (see itemFromEmail_), { cancels: true, ... }, or
 *                   { skipped: "the reason" } when the email isn't an errand
 */
const BRAIN = {
  category: (text) => categoryFromRules_(text),
  email: (mail) => itemFromEmail_(mail),
};

/* ========== Web app ========== */

// The app reads missions here: GET ?key=...  Add &callback=... for JSONP.
function doGet(e) {
  return respond_(e, () => {
    const today = today_();
    return {
      date: today,
      generatedAt: new Date().toISOString(),
      missions: buildMissions_(loadAll_(), today),
    };
  });
}

// The iOS Shortcut sends { "reminders": [...], "events": [...] } here: POST ?key=...
//   reminder: { title, due, created, notes, location, completed }
//   event:    { title, start, end, allDay, notes, location }
// Dates are ISO 8601. Only the title is required. Each POST replaces the one
// before it, but a list that isn't mentioned at all is kept.
function doPost(e) {
  return respond_(e, () => {
    const body = JSON.parse((e.postData && e.postData.contents) || '{}');
    saveShortcut_(body);
    geocodeMissing_(LOOKUP.perSync);
    return { missions: buildMissions_(loadAll_(), today_()).length };
  });
}

// Checks the key first. Apps Script can't set a status code, so errors are JSON too.
function respond_(e, work) {
  const params = (e && e.parameter) || {};
  let result;
  if (!isKey_(params.key)) {
    result = { ok: false, error: 'unauthorized' };
  } else {
    try {
      result = Object.assign({ ok: true }, work());
    } catch (error) {
      console.error(error && error.stack || error);
      result = { ok: false, error: 'failed' };
    }
  }
  const json = JSON.stringify(result);
  if (params.callback && /^[A-Za-z_]\w{0,60}$/.test(params.callback)) {
    return ContentService.createTextOutput(`${params.callback}(${json});`)
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

// Without a key in Script Properties, everything is rejected.
function isKey_(given) {
  const key = PropertiesService.getScriptProperties().getProperty('KEY');
  return Boolean(key) && key.length >= 16 && given === key;
}

/* ========== Run by hand, or by the trigger ========== */

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('KEY')) {
    props.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40));
  }
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'refresh')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(30).create();
  refresh();
  console.log('Setup is done. Your secret key is:\n\n%s\n\nIt is also under Project Settings > Script Properties > KEY.', props.getProperty('KEY'));
}

// The trigger runs this every 30 minutes.
function refresh() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the previous run is still busy
  try {
    scanMail_();
    geocodeMissing_(LOOKUP.perRefresh);
  } finally {
    lock.releaseLock();
  }
}

function checkSetup() {
  const check = (name, work) => {
    try { console.log('%s: %s', name, work()); } catch (error) { console.error('%s: FAILED. %s', name, error.message); }
  };
  check('Secret key', () => (isKey_(PropertiesService.getScriptProperties().getProperty('KEY')) ? 'OK' : 'MISSING or shorter than 16 characters. Run setup.'));
  check('30-minute trigger', () => (ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'refresh') ? 'OK' : 'MISSING. Run setup.'));
  check('Email errands found', () => {
    const items = load_('mail', { items: [] }).items;
    return `${items.length}${items.map((i) => `\n  - ${i.title} (${i.category}, ${i.date || 'no date'} ${i.time || ''})`).join('')}`;
  });
  const cityHall = 'Rådhuspladsen 1, 1550 København V';
  const spot = (hit) => (hit.lat ? `OK (${hit.lat}, ${hit.lng}, ${hit.area})` : 'No result for a known address');
  check('Address lookup, Photon', () => spot(askPhoton_(cityHall)));
  check('Address lookup, Google', () => spot(askGoogle_(cityHall)));
  check('Missions today', () => buildMissions_(loadAll_(), today_()).length);
}

// Reads the last 14 days again and logs what happens to each email. Changes nothing.
// The log is private: it shows your subjects and senders.
function explainEmails() {
  const today = today_();
  const since = Date.now() - MAIL_DAYS * 86400000;
  const { messages, isCut } = recentMail_(since);
  let taken = 0;
  const lines = messages.map((m) => {
    let result;
    try {
      const found = BRAIN.email(mailFrom_(m)) || { skipped: 'not an errand' };
      if (!found.skipped) taken++;
      if (found.skipped) result = `SKIPPED: ${found.skipped}`;
      else if (found.cancels) result = `TAKEN as a cancelled appointment or collected parcel (${found.date || 'no date'})`;
      else {
        result = `TAKEN: ${found.title} (${[found.category, found.date || 'no date', found.time, found.cost, found.place].filter(Boolean).join(', ')})`;
        if (isExpired_(found, today)) result += '. It is over, so it is not a mission any more';
      }
    } catch (error) {
      result = `FAILED: ${error.message}`;
    }
    return `${day_(m.getDate())}  "${clean_(m.getSubject(), 120)}"\n    from ${clean_(m.getFrom(), 100)}\n    ${result}`;
  });
  for (let i = 0; i < lines.length; i += 10) console.log('%s', lines.slice(i, i + 10).join('\n\n'));
  const hidden = GmailApp.search(`after:${Math.floor(since / 1000)} {category:promotions category:social}`, 0, 500).length;
  console.log('%s emails scanned: %s taken, %s skipped.%s', lines.length, taken, lines.length - taken,
    isCut ? ` Only the newest ${MAIL_MAX_THREADS} conversations were read.` : '');
  console.log('%s conversations under Promotions or Social were not scanned.', hidden);
}

function addTestMissions() {
  const today = today_();
  saveShortcut_({
    reminders: [
      { title: 'Clean the kitchen', due: addDays_(today, -1) },
      { title: 'Buy milk and bread', due: today },
    ],
    events: [
      { title: 'Test: haircut', start: `${today}T13:30`, location: 'Jægersborggade 20, 2200 København N', notes: 'Made up by addTestMissions.' },
      { title: 'Test: team sync', start: `${today}T11:00`, location: 'https://meet.example.com/test' },
    ],
  });
  geocodeMissing_(LOOKUP.perSync);
  console.log('Added. Open the app to see them. Run removeTestMissions when you are done.');
}

function removeTestMissions() {
  saveShortcut_({ reminders: [], events: [] });
  console.log('Removed.');
}

/* ========== Storage: Script Properties ========== */

// A value can hold 9 KB, so each list is JSON cut into pieces: "mail" holds the
// number of pieces, "mail.0", "mail.1"... the pieces themselves.
const PIECE = 4000; // characters; at most 2 bytes each after escaping

function save_(name, value) {
  const props = PropertiesService.getScriptProperties();
  const json = JSON.stringify(value)
    .replace(/[\u0100-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const pieces = {};
  let count = 0;
  for (let i = 0; i < json.length; i += PIECE) pieces[`${name}.${count++}`] = json.slice(i, i + PIECE);
  const before = Number(props.getProperty(name)) || 0;
  pieces[name] = String(count);
  props.setProperties(pieces);
  for (let i = count; i < before; i++) props.deleteProperty(`${name}.${i}`);
}

function load_(name, fallback, all) {
  const props = all || PropertiesService.getScriptProperties().getProperties();
  let json = '';
  for (let i = 0; i < (Number(props[name]) || 0); i++) json += props[`${name}.${i}`] || '';
  try { return JSON.parse(json); } catch (error) { return fallback; }
}

function loadAll_() {
  const all = PropertiesService.getScriptProperties().getProperties();
  return {
    shortcut: load_('shortcut', { reminders: [], events: [] }, all),
    mail: load_('mail', { items: [] }, all),
    places: load_('places', {}, all),
  };
}

// Keeps only the fields we use, cut to a sensible length.
function saveShortcut_(body) {
  const saved = load_('shortcut', { reminders: [], events: [] });
  const tidy = (value, fields) => toList_(value)
    .filter((item) => item && typeof item === 'object' && clean_(item.title))
    .slice(0, MAX_ITEMS)
    .map((item) => {
      const kept = {};
      fields.forEach((f) => { if (item[f] !== undefined && item[f] !== null && item[f] !== '') kept[f] = String(item[f]).slice(0, 300); });
      return kept;
    });
  if ('reminders' in body) saved.reminders = tidy(body.reminders, ['title', 'due', 'created', 'notes', 'location', 'completed']);
  if ('events' in body) saved.events = tidy(body.events, ['title', 'start', 'end', 'allDay', 'notes', 'location']);
  save_('shortcut', saved);
}

// The Shortcuts app is sloppy about lists: they can arrive nested, as one single
// item, or as JSON text with one item per line.
function toList_(value) {
  if (Array.isArray(value)) return value.reduce((all, v) => all.concat(toList_(v)), []);
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return [];
    try { return toList_(JSON.parse(text)); } catch (error) { /* maybe one per line */ }
    const lines = text.split('\n');
    return lines.length > 1 ? toList_(lines) : [];
  }
  return value && typeof value === 'object' ? [value] : [];
}

/* ========== Items to missions ========== */

// An "item" is an errand from any source, before it becomes a mission:
// { id, kind, source, category, title, date, time, place, query, area, cost, tip,
//   bonus, sender, code, received }
// kind is "appointment", "parcel", "bill" or "todo". query is the address to look up.

function buildMissions_(data, today) {
  const items = [
    ...data.shortcut.events.map(itemFromEvent_),
    ...data.shortcut.reminders.map(itemFromReminder_),
    ...data.mail.items,
  ].filter((item) => item && isForToday_(item, today));
  return merge_(items).map((item) => missionFromItem_(item, data.places, today));
}

function isForToday_(item, today) {
  if (item.kind === 'appointment') return item.date === today;
  if (item.kind === 'bill') return !isExpired_(item, today) && (!item.date || item.date <= addDays_(today, BILL_DAYS_AHEAD));
  if (item.kind === 'parcel') return !isExpired_(item, today);
  return !item.date || item.date <= today;
}

function isExpired_(item, today) {
  if (item.kind === 'appointment') return item.date < today;
  if (item.kind === 'parcel') return (item.date || addDays_(item.received, PARCEL_DAYS)) < today;
  if (item.kind === 'bill') return addDays_(item.date || item.received, BILL_DAYS_AFTER) < today;
  return false;
}

// Only chores can be overdue: reminders and unpaid bills from before today. An
// appointment whose time has passed is not.
function isOverdue_(item, today) {
  return (item.kind === 'todo' || item.kind === 'bill') && Boolean(item.date) && item.date < today;
}

function missionFromItem_(item, places, today) {
  const spot = (item.query && places[placeKey_(item.query)]) || {};
  const overdue = isOverdue_(item, today);
  return {
    id: item.id,
    aliases: item.aliases || [],
    title: item.title,
    category: item.category,
    chapter: overdue ? 'heat' : chapter_(item.time),
    time: item.time || null,
    area: item.area || spot.area || null,
    place: item.place || null,
    lat: spot.lat || null,
    lng: spot.lng || null,
    cost: item.cost || (FREE.includes(item.category) ? 'Free' : null),
    tip: item.tip || TIPS[item.category] || null,
    reward: null, // the app uses the category's reward, plus the bonus
    bonus: item.bonus || 0,
    overdue,
    dueDate: item.date || null,
    source: item.source,
  };
}

function chapter_(time) {
  if (!time) return 'anytime';
  return time < '12:00' ? 'morning' : time < '17:00' ? 'afternoon' : 'evening';
}

// The same errand can be in the calendar and in one or more emails. The first one
// stays (the calendar comes first) and takes over what it is missing. The other ids
// become aliases, so a finished mission stays finished whichever one the app knew.
function merge_(items) {
  const merged = [];
  items.forEach((item) => {
    const twin = merged.find((other) => isSame_(other, item));
    if (!twin) { merged.push(Object.assign({}, item, { aliases: [] })); return; }
    twin.aliases.push(item.id);
    ['time', 'place', 'cost', 'tip', 'code'].forEach((f) => { if (!twin[f]) twin[f] = item[f]; });
    if (!twin.query) { twin.query = item.query; twin.area = item.area; }
  });
  return merged;
}

function isSame_(a, b) {
  if (a.id === b.id) return true;
  const bothMail = a.source === 'email' && b.source === 'email';
  if (a.source === b.source && !bothMail) return false;
  if (a.kind === 'parcel' && b.kind === 'parcel') {
    if (a.sender !== b.sender) return false;
    return a.code && b.code ? a.code === b.code : Boolean(a.place) && a.place === b.place;
  }
  if (a.kind === 'bill' && b.kind === 'bill') {
    return a.sender === b.sender && a.cost === b.cost && a.date === b.date;
  }
  if (a.date !== b.date || !a.date) return false;
  if (a.title.toLowerCase() === b.title.toLowerCase() && a.time === b.time) return true;
  return a.kind === 'appointment' && b.kind === 'appointment' && a.category === b.category
    && Boolean(a.time && b.time) && Math.abs(minutes_(a.time) - minutes_(b.time)) <= 15;
}

/* ========== Reminders and calendar events ========== */

// Shortcuts has no ids for reminders and events, so these come from the content.
// The date is part of it: next week's "Laundry" is a new mission.
function itemFromReminder_(r) {
  if (/^(true|yes|ja|1)$/i.test(r.completed || '')) return null;
  const due = parseWhen_(r.due);
  return Object.assign(describe_(r), {
    id: `reminder-${hash_([r.title, due.date || r.created || ''].join('|'))}`,
    kind: 'todo',
    source: 'reminder',
    date: due.date,
    time: due.time === '00:00' ? null : due.time, // midnight means "no time set"
  });
}

function itemFromEvent_(event) {
  const start = parseWhen_(event.start);
  if (!start.date) return null;
  const end = parseWhen_(event.end);
  const allDay = /^(true|yes|ja|1)$/i.test(event.allDay || '') || (start.time === '00:00' && (!end.time || end.time === '00:00'));
  const time = allDay ? null : start.time;
  const length = time && end.time && end.date === start.date ? minutes_(end.time) - minutes_(time) : 0;
  return Object.assign(describe_(event), {
    id: `event-${hash_([event.title, start.date, time || ''].join('|'))}`,
    kind: 'appointment',
    source: 'calendar',
    date: start.date,
    time,
    bonus: Math.max(0, Math.min(200, Math.floor((length - 60) / 30) * 50)), // long ones pay more
  });
}

function describe_(entry) {
  const title = clean_(entry.title, 70);
  const notes = clean_(entry.notes, 300);
  const location = clean_(String(entry.location || '').replace(/\s*\n\s*/g, ', '), 120).replace(/,\s*(Danmark|Denmark)$/i, '');
  const online = /https?:|\b(zoom|teams|google meet|online)\b/i.test(location);
  const address = findAddress_(location) || findAddress_(`${title}\n${notes}`);
  const vague = /^(hjem|hjemme|home|work|arbejde|kontor|kontoret|office|the office)$/i.test(location);
  const category = BRAIN.category(title);
  const firstNote = String(entry.notes || '').split('\n').map((l) => clean_(l, 140)).find((l) => l && !/https?:|[_=-]{4,}/.test(l));
  const cost = findPrice_(`${title}\n${notes}`);
  return {
    category: category === 'other' ? BRAIN.category(`${notes} ${location}`) : category,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    place: online ? 'Online' : location || (address && address.text) || null,
    query: online ? null : address ? address.text : location && !vague ? location : null,
    area: online ? null : address && address.area,
    cost: cost ? `≈ ${kroner_(cost)}` : null,
    tip: firstNote || (online ? 'Use the link in your calendar.' : null),
  };
}

/* ========== Gmail ========== */

function scanMail_() {
  const now = Date.now();
  const today = today_();
  const saved = load_('mail', { items: [] });
  const fresh = saved.rules !== RULES_VERSION;
  // Overlap with the last scan by 6 hours. Reading an email twice changes nothing.
  const oldest = now - MAIL_DAYS * 86400000;
  const since = fresh ? oldest : Math.max(oldest, (saved.scannedAt || 0) - 6 * 3600000);
  const { messages } = recentMail_(since);

  let items = fresh ? [] : saved.items;
  messages.forEach((m) => {
    try {
      items = applyMail_(items, BRAIN.email(mailFrom_(m)));
    } catch (error) {
      console.warn('Skipped an email: %s', error.message);
    }
  });
  items = items.filter((item) => !isExpired_(item, today)).slice(-MAX_ITEMS);
  save_('mail', { rules: RULES_VERSION, scannedAt: now, items });
}

// Oldest first, so a cancellation comes after the booking it is about.
function recentMail_(since) {
  const query = `after:${Math.floor(since / 1000)} -category:promotions -category:social -in:chats -in:sent -in:drafts`;
  const messages = [];
  let isCut = true;
  for (let start = 0; start < MAIL_MAX_THREADS; start += 50) {
    const threads = GmailApp.search(query, start, 50);
    GmailApp.getMessagesForThreads(threads).forEach((thread) => thread.forEach((m) => {
      if (m.getDate().getTime() >= since) messages.push(m);
    }));
    if (threads.length < 50) { isCut = false; break; }
  }
  messages.sort((a, b) => a.getDate() - b.getDate());
  return { messages, isCut };
}

const mailFrom_ = (m) => ({
  id: m.getId(),
  from: m.getFrom(),
  subject: m.getSubject(),
  body: m.getPlainBody(),
  day: day_(m.getDate()),
});

// Adds an item, or removes the one that a cancellation is about.
function applyMail_(items, found) {
  if (!found || found.skipped) return items;
  if (found.cancels) {
    const about = items.filter((i) => i.sender === found.sender && i.kind === found.kind
      && (!found.date || i.date === found.date) && i.received <= found.received);
    // When it isn't clear which one it is, keep them all.
    return about.length === 1 ? items.filter((i) => i !== about[0]) : items;
  }
  let rest = items.filter((i) => i.id !== found.id);
  if (found.moved) {
    const old = rest.filter((i) => i.sender === found.sender && i.kind === found.kind && i.category === found.category);
    if (old.length === 1) rest = rest.filter((i) => i !== old[0]);
  }
  return rest.concat(found);
}

const PARCEL_READY = /(klar til (afhentning|at blive hentet)|kan (nu )?afhentes|(pakke|ordre)[^.\n]{0,40}(kan (nu )?hentes|ligger klar)|hent din (pakke|ordre)|din pakke venter|ready (for|to) (pick ?-?up|collect|be picked)|waiting (for you )?to be (picked up|collected)|pick up your (parcel|package|order)|collect your (parcel|package|order))/i;
const PARCEL_NOT_YET = /(så snart|når) (din |den |pakken |ordren )+.{0,30}(er )?klar|(when|once|as soon as) (it|your (parcel|package|order)) (is|are) ready|(will be|bliver) (ready|klar)/i;
const PARCEL_DONE = /(er|blev|er blevet) (nu )?(afhentet|udleveret)|(has been|was) (picked up|collected)/i;
const BILL_WORD = /(?<!\p{L})(\p{L}*(?<!be|ud|til)regning(en)?|faktura(en)?|invoice|bill|rykker|betalingspåmindelse|opkrævning|payment reminder)(?!\p{L})/iu;
const BILL_PAY = /forfald|betalingsfrist|skal betales|betales senest|at betale|betalingsdato|rettidig|amount due|due date|payment due|please pay|pay by|rykker/i;
const BILL_PAID = /tak for (din )?betaling|er (allerede )?betalt|betaling(en)? (er )?(modtaget|gennemført)|has been paid|payment (was )?(received|successful)|already paid|trækkes automatisk|betales automatisk|(via|over|tilmeldt) betalingsservice|automatically (charged|paid|withdrawn)|direct debit/i;
const BOOKING = /bekræft|booking|reservation|reserveret|din tid|tidsbestilling|aftale|påmindelse|appointment|confirm|reminder/i;
const CANCELLED = /(er|er blevet|er nu) (aflyst|annulleret)|(has been|is|was) cancell?ed/i;
const CANCELLED_SUBJECT = /aflyst|aflysning|annuller|cancell?ed|cancellation/i;
const MOVED = /(tid|aftale|booking|appointment)[^.\n]{0,30} (er|er blevet|has been) (flyttet|ændret|moved|changed|rescheduled)|ny tid|ændring af din|rescheduled/i;
// "If your bill is paid..." and "not collected" don't count.
const MAYBE = /(?<!\p{L})(hvis|såfremt|medmindre|når|ikke|if|unless|when|once|not|until)(?!\p{L})/iu;
const INVITE = /^(re:|sv:|fwd?:|vs:|\s)*(invitation|updated invitation|opdateret invitation|accepted|declined|accepteret|afvist)\b.*:/i;
const EMAIL_APPOINTMENTS = ['barber', 'health', 'gym', 'clothes', 'laundry'];

function itemFromEmail_(mail) {
  const subject = clean_(mail.subject, 200);
  const body = readable_(mail.body);
  const text = `${subject}\n${body}`;
  const base = {
    id: `mail-${mail.id}`,
    source: 'email',
    sender: hash_((String(mail.from).match(/[^\s<>]+@[^\s<>]+/) || [''])[0].toLowerCase()),
    received: mail.day,
  };
  const name = senderName_(mail.from, subject);
  const why = []; // why this isn't an errand, for explainEmails
  const address = findAddress_(body);
  const where = address && {
    place: [name, address.text].filter(Boolean).join(', '),
    query: address.text,
    area: address.area,
  };

  // Parcels and click-and-collect orders, once they are ready
  if (/pakke|parcel|package|ordre|order|afhent|forsendelse|shipment/i.test(text)) {
    if (says_(PARCEL_DONE, text)) return Object.assign(base, { cancels: true, kind: 'parcel' });
    if (PARCEL_READY.test(subject) || (PARCEL_READY.test(body) && !PARCEL_NOT_YET.test(body))) {
      const code = findCode_(body);
      return Object.assign(base, where, {
        kind: 'parcel',
        category: 'parcel',
        title: name ? `Grab the ${name} parcel` : 'Grab the parcel',
        date: findLabelledDay_(text, /senest|inden|frem til|sidste (afhentnings)?dag|until|before|no later than|latest/i, mail.day),
        time: null,
        cost: 'Already paid',
        tip: code ? `Pickup code: ${code}` : 'Show the pickup code from the email.',
        code,
      });
    }
    why.push(PARCEL_READY.test(body) ? 'parcel or order: only says it will be ready later' : 'parcel or order: does not say it is ready for pickup');
  }

  // Bills that still have to be paid
  if (BILL_WORD.test(text)) {
    const amount = findBillAmount_(text);
    if (/kvittering|receipt/i.test(subject)) why.push('bill: the subject says it is a receipt');
    else if (says_(BILL_PAID, text)) why.push('bill: says it is paid, or paid automatically');
    else if (!BILL_PAY.test(text)) why.push('bill: does not say it still has to be paid');
    else if (!amount) why.push('bill: no amount in kr');
    else {
      return Object.assign(base, {
        kind: 'bill',
        category: 'bill',
        title: name ? `Pay ${name}` : 'Pay the bill',
        date: findLabelledDay_(text, /forfald\p{L}*|betalingsfrist|betalingsdato|betales|rettidig\p{L}*|senest|due( date)?|pay by/iu, addDays_(mail.day, -60)),
        time: null,
        cost: kroner_(amount),
        tip: TIPS.bill,
      });
    }
  }

  // Appointments. Calendar invitations are in the calendar already.
  if (INVITE.test(subject)) return { skipped: 'a calendar invitation, which is in the calendar already' };
  const obvious = BRAIN.category(`${subject} ${mail.from}`);
  const booked = BOOKING.test(text);
  let category = EMAIL_APPOINTMENTS.includes(obvious) ? obvious : null;
  if (!category && booked) {
    const guess = BRAIN.category(body.slice(0, 1500));
    if (EMAIL_APPOINTMENTS.includes(guess)) category = guess;
    else if (BOOKING.test(subject)) category = 'other';
  }
  if (!category) {
    if (booked) why.push('appointment: has a booking word, but no known kind of appointment, and the subject has no booking word');
    return { skipped: why.join('; ') || 'no words for a parcel, a bill or an appointment' };
  }
  const when = findAppointment_(text, mail.day);
  if (CANCELLED_SUBJECT.test(subject) || says_(CANCELLED, text)) {
    return Object.assign(base, { cancels: true, kind: 'appointment', date: when && when.date });
  }
  if (!when) {
    const days = findDays_(text, mail.day).map((d) => d.day).slice(0, 5);
    why.push(`appointment (${category}): ${days.length ? `found ${days.join(', ')}, but no coming date with a time next to it` : 'no date found'}`);
    return { skipped: why.join('; ') };
  }
  const price = findPrice_(body);
  return Object.assign(base, where, {
    kind: 'appointment',
    category,
    title: appointmentTitle_(category, name, `${name} ${text}`),
    date: when.date,
    time: when.time,
    cost: /forudbetalt|allerede betalt|prepaid|already paid/i.test(body) ? 'Already paid' : price ? `≈ ${kroner_(price)}` : null,
    tip: TIPS[category],
    moved: MOVED.test(text) || undefined,
  });
}

function appointmentTitle_(category, name, text) {
  const what = {
    barber: 'Haircut',
    health: /tand|dent/i.test(text) ? 'Dentist' : /fysio|physio/i.test(text) ? 'Physio' : 'Doctor',
    gym: 'Training',
    clothes: 'Fitting',
    laundry: 'Laundry run',
    other: 'Show up',
  }[category];
  return name ? `${what} at ${name}` : category === 'other' ? 'Show up on time' : what;
}

/* ========== Reading text ========== */

// Whether one sentence states this, without an "if" or a "not".
function says_(pattern, text) {
  return text.split(/[.!?\n]+/).some((sentence) => pattern.test(sentence) && !MAYBE.test(sentence));
}

function categoryFromRules_(text) {
  const rule = CATEGORY_RULES.find(([, words]) => words.some((word) => {
    const whole = word.endsWith('$');
    const plain = (whole ? word.slice(0, -1) : word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![\\p{L}\\d])${plain}${whole ? '(?![\\p{L}\\d])' : ''}`, 'iu').test(text);
  }));
  return rule ? rule[0] : 'other';
}

function clean_(value, max) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/[\u0000-\u001f\u007f\u00a0\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]+/g, ' ')
    .replace(/ {2,}/g, ' ').trim().slice(0, max || 300).trim();
}

// The email's own text: no links, quoted replies or invisible characters.
function readable_(body) {
  return String(body || '')
    .slice(0, 20000)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\u00a0\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\t]/g, ' ')
    .split(/\r?\n/)
    .filter((line) => !/^\s*>/.test(line) && !/^\s*\*?(sent|sendt):/i.test(line))
    .map((line) => line.replace(/\*/g, '').replace(/ {2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 6000);
}

// "Haircut at X": from "hos X" in the subject, the sender's name, or the domain.
function senderName_(from, subject) {
  const word = "[\\p{Lu}\\d][\\p{L}\\d&'’.-]*";
  const inSubject = subject.match(new RegExp(`(?<!\\p{L})(?:hos|fra|from|at|with)\\s+(${word}(?:\\s(?:&|og|and|${word})){0,3})`, 'u'));
  const tidy = (s) => clean_(s, 80)
    .replace(/^["']+|["']+$/g, '')
    .replace(/\s+(via|from|fra)\s.*$/i, '')
    .replace(/\s*[|(–,].*$/, '')
    .replace(/\s+(a\/s|aps|i\/s|ivs)\.?$/i, '')
    .replace(/[.\s-]+$/, '')
    .slice(0, 32).trim();
  if (inSubject && !/^\d+([:.]\d+)?$/.test(inSubject[1]) && !/^(man|tirs|ons|tors|fre|lør|søn|mon|tue|wed|thu|fri|sat|sun)\p{L}*day?|^\d{1,2}[.:/]/iu.test(inSubject[1])) {
    return tidy(inSubject[1]);
  }
  const shown = tidy(String(from).replace(/<.*$/, ''));
  if (shown && !shown.includes('@') && !/no-?reply|^(info|booking|support|kontakt|contact|mail|kundeservice|customer service|notifications?|service|bestilling)$/i.test(shown)) return shown;
  const domain = (String(from).match(/@([\w.-]+)/) || ['', ''])[1].toLowerCase().split('.');
  const label = domain.length > 1 ? domain[domain.length - 2] : '';
  if (!label || /^(gmail|hotmail|outlook|live|icloud|me|yahoo|mail)$/.test(label)) return '';
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/* ---------- Dates and times ---------- */

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, maj: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12 };
const MONTH = '(jan(?:uar|uary)?|feb(?:ruar|ruary)?|mar(?:ts|ch)?|apr(?:il)?|maj|may|jun[ei]?|jul[iy]?|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?!\\p{L})\\.?';
const DATE_PATTERNS = [
  // 2026-12-14
  [/(?<!\d)(20\d\d)-(\d\d)-(\d\d)(?!\d)/g, (m) => [m[3], m[2], m[1]]],
  // 14. december 2026, 14th of December
  [new RegExp(`(?<![\\d.,:])(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH}(?:,?\\s+(20\\d\\d)(?!\\d))?`, 'giu'), (m) => [m[1], monthNumber_(m[2]), m[3]]],
  // December 14, 2026
  [new RegExp(`(?<!\\p{L})${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[:.]\\d)(?:,?\\s+(20\\d\\d)(?!\\d))?`, 'giu'), (m) => [m[2], monthNumber_(m[1]), m[3]]],
  // 14/12/2026, 14.12.26
  [/(?<![\d.,/-])(\d{1,2})([/.-])(\d{1,2})\2(20\d\d|\d\d)(?![\d/-])/g, (m) => [m[1], m[3], m[4].length === 2 ? `20${m[4]}` : m[4]]],
  // 14/12, but not 24/7
  [/(?<![\d.,/-])(?!24\/7)(\d{1,2})\/(\d{1,2})(?![\d/])/g, (m) => [m[1], m[2], null]],
];

const monthNumber_ = (name) => MONTHS[name.slice(0, 3).toLowerCase()];

// Every date in the text as { day: "YYYY-MM-DD", start, end }, in reading order.
// Without a year, it's the one that puts the date closest after the email.
function findDays_(text, mailDay) {
  const found = [];
  DATE_PATTERNS.forEach(([pattern, parts]) => {
    for (const m of text.matchAll(pattern)) {
      const start = m.index;
      const end = start + m[0].length;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      const [d, month, year] = parts(m);
      let day = isoDay_(year || mailDay.slice(0, 4), month, d);
      if (day && !year && day < addDays_(mailDay, -60)) day = isoDay_(Number(mailDay.slice(0, 4)) + 1, month, d);
      if (day) found.push({ day, start, end });
    }
  });
  for (const m of text.matchAll(/(?<!\p{L})(i morgen|tomorrow)(?!\p{L})/giu)) {
    found.push({ day: addDays_(mailDay, 1), start: m.index, end: m.index + m[0].length });
  }
  return found.sort((a, b) => a.start - b.start);
}

function findTime_(text) {
  const patterns = [
    /(?<!\p{L})(?:kl\.?|klokken)\s*(\d{1,2})(?:[:.](\d{2}))?(?!\d)()/iu,
    /(?<![\d:.,])(\d{1,2}):(\d{2})(?!\d)\s*([ap]\.?m\b)?/i,
    /(?<![\d:.,])(\d{1,2})()\s*([ap]\.?m\b)/i,
  ];
  const hits = patterns.map((p) => text.match(p)).filter(Boolean).sort((a, b) => a.index - b.index);
  for (const [, h, min, half] of hits) {
    let hour = Number(h);
    if (half) hour = (hour % 12) + (/^p/i.test(half) ? 12 : 0);
    if (hour < 24 && Number(min || 0) < 60) return `${pad_(hour)}:${pad_(min || 0)}`;
  }
  return null;
}

// The first date with a time next to it, skipping "cancel before..." dates.
function findAppointment_(text, mailDay) {
  const days = findDays_(text, mailDay);
  for (let i = 0; i < days.length; i++) {
    const { day, start, end } = days[i];
    const before = text.slice(Math.max(0, start - 45, i ? days[i - 1].end : 0), start)
      .split(/\n|[.!?] (?=\p{Lu})/u).pop(); // only this sentence
    if (day < mailDay || /afbud|afbestil|aflys|afmeld|cancel|senest|before|no later/i.test(before)) continue;
    const next = i + 1 < days.length ? days[i + 1].start : text.length;
    const time = findTime_(text.slice(end, Math.min(next, end + 60))) || findTime_(before);
    if (time) return { date: day, time };
  }
  return null;
}

// The first date shortly after a label such as "due date" or "senest".
function findLabelledDay_(text, label, earliest) {
  const days = findDays_(text, earliest);
  const every = new RegExp(label.source, `${label.flags}g`);
  for (const m of text.matchAll(every)) {
    const end = m.index + m[0].length;
    const hit = days.find((d) => d.start >= end && d.start - end <= 40 && d.day >= earliest);
    if (hit) return hit.day;
  }
  return null;
}

// "2026-12-14T13:30:00+01:00" to Copenhagen's { date, time }
function parseWhen_(value) {
  const text = String(value || '').trim();
  const local = text.match(/^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?)?$/);
  if (local) return { date: local[1], time: local[2] || null };
  const moment = text && new Date(text.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'));
  if (!moment || isNaN(moment)) return { date: null, time: null };
  return { date: day_(moment), time: Utilities.formatDate(moment, TZ, 'HH:mm') };
}

const pad_ = (n) => String(n).padStart(2, '0');
const day_ = (date) => Utilities.formatDate(date, TZ, 'yyyy-MM-dd');
const today_ = () => day_(new Date());
const minutes_ = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
function addDays_(day, n) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
}
function isoDay_(y, m, d) {
  const day = `${y}-${pad_(m)}-${pad_(d)}`;
  const date = new Date(`${day}T12:00:00Z`);
  return !isNaN(date) && date.toISOString().slice(0, 10) === day ? day : null; // no 31 February
}

/* ---------- Money and codes ---------- */

const NUMBER = '(\\d{1,3}(?:[.,]\\d{3})+(?:[.,]\\d{2})?|\\d+(?:[.,]\\d{2})?)(?!\\d)';
const AMOUNT = new RegExp(`(?<!\\p{L})(?:kr\\.?|dkk)\\s*${NUMBER}|(?<![\\d.,])${NUMBER}\\s*(?:,-|kr(?!\\p{L})|kroner|dkk)`, 'giu');

function findAmounts_(text) {
  return [...text.matchAll(AMOUNT)].map((m) => ({
    value: Number((m[1] || m[2]).replace(/[.,](?=\d{3})/g, '').replace(',', '.')),
    before: text.slice(Math.max(0, m.index - 50), m.index),
    after: text.slice(m.index + m[0].length, m.index + m[0].length + 30),
  })).filter((a) => a.value > 0);
}

// What a visit costs: the one called a price, or else the first that isn't a fee.
function findPrice_(text) {
  const amounts = findAmounts_(text).filter((a) => !/gebyr|udebliv|no-?show|\bfee|depositum|deposit|rabat|discount/i.test(a.before + a.after));
  const named = amounts.find((a) => /pris|price|total|i alt|beløb/i.test(a.before));
  return (named || amounts[0] || {}).value || null;
}

function findBillAmount_(text) {
  const amounts = findAmounts_(text);
  const named = amounts.find((a) => /at betale|skal betales|til betaling|beløb|amount due|total|i alt|to pay/i.test(a.before));
  return named ? named.value : Math.max(0, ...amounts.map((a) => a.value)) || null;
}

const kroner_ = (value) => `${String(Math.round(value)).replace(/\B(?=(\d{3})+$)/g, '.')} kr`;

function findCode_(text) {
  const m = text.match(/(?:afhentnings?kode|hentekode|udleveringskode|pinkode|pin|kode|(?:pick-?\s?up|collection)\s+code|code)(?!\p{L})(?:\s+(?:er|is))?\s*[:#-]?\s*((?=[A-Z-]*\d)[A-Z\d][A-Z\d-]{2,11})(?![\p{L}\d])/iu);
  return m ? m[1].toUpperCase() : null;
}

/* ---------- Addresses ---------- */

const STREET_END = '(?:gade|vej|allé|plads|pladsen|stræde|torv|torvet|boulevard|brygge|vænge|kaj|gården|parken|bakke|havn|vold|voldgade)';
const ADDRESS = new RegExp(
  "(?<![\\p{L}\\d])(\\p{Lu}[\\p{L}.'’-]*(?: \\p{L}[\\p{L}.'’-]*){0,3}) (\\d{1,3} ?[A-Z]?)(?!\\d|\\p{L}|[:.]\\d)"
  + '(?:,? *(?:st|kld?|\\d{1,2})\\.? *(?:sal)?\\.?,? *(?:tv|th|mf)?\\.?(?![\\p{L}\\d]))?' // floor and door
  + '(?:[\\s,]*(?:DK-?)?((?!20(?!00))[1-9]\\d{3}) (\\p{Lu}\\p{L}+(?: (?:NV|SV|NØ|[NSVØKC])(?!\\p{L}))?))?', 'gu');

// The first Danish street address: { text: "Jægersborggade 20, 2200 København N", area }
function findAddress_(text) {
  for (const m of String(text || '').matchAll(ADDRESS)) {
    const [, words, number, postcode, city] = m;
    const street = streetName_(words);
    // Without a postcode, it has to look like a street name.
    if (!postcode && !new RegExp(`${STREET_END}$`, 'iu').test(street)) continue;
    const house = `${street} ${number.trim()}`;
    return { text: postcode ? `${house}, ${postcode} ${city}` : house, area: postcode ? area_(postcode, city) : null };
  }
  return null;
}

// "Salon Saks Jægersborggade" to "Jægersborggade", but keep "Gammel Kongevej"
// and "H.C. Andersens Boulevard".
function streetName_(words) {
  const list = words.split(' ');
  const last = list[list.length - 1];
  if (new RegExp(`^${STREET_END}$`, 'iu').test(last)) return list.slice(/\./.test(list[list.length - 3] || '') ? -3 : -2).join(' ');
  if (!new RegExp(`${STREET_END}$`, 'iu').test(last)) return words;
  const keep = /^(gammel|gl\.?|ny|nye|store|st\.?|lille|ll\.?|nørre|sønder|øster|vester|sankt|skt\.?|kongens|dronning|bag)$/i;
  return list.slice(keep.test(list[list.length - 2] || '') ? -2 : -1).join(' ');
}

const AREAS = [
  [1000, 1399, 'Indre By'], [1400, 1449, 'Christianshavn'], [1450, 1499, 'Indre By'],
  [1500, 1799, 'Vesterbro'], [1800, 2000, 'Frederiksberg'], [2100, 2100, 'Østerbro'],
  [2150, 2150, 'Nordhavn'], [2200, 2200, 'Nørrebro'], [2300, 2300, 'Amager'],
  [2400, 2400, 'Nordvest'], [2450, 2450, 'Sydhavnen'], [2500, 2500, 'Valby'],
  [2700, 2700, 'Brønshøj'], [2720, 2720, 'Vanløse'],
];

function area_(postcode, city) {
  const code = Number(postcode);
  const hit = AREAS.find(([from, to]) => code >= from && code <= to);
  return hit ? hit[2] : city || null;
}

/* ========== Addresses to coordinates ========== */

const placeKey_ = (query) => query.toLowerCase();

// Looks up the addresses of today's and coming errands that aren't cached yet.
// Only the address or place is sent, never the errand itself.
function geocodeMissing_(max) {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(100)) return; // another run is doing this already
  try {
    const data = loadAll_();
    const today = today_();
    const items = [
      ...data.shortcut.events.map(itemFromEvent_),
      ...data.shortcut.reminders.map(itemFromReminder_),
      ...data.mail.items,
    ].filter((item) => item && item.query && !isExpired_(item, today));
    const isKnown = (query) => {
      const spot = data.places[placeKey_(query)];
      return spot && (spot.lat ? !spot.until || spot.until >= today : spot.missed > addDays_(today, -LOOKUP.retryMissAfterDays));
    };
    const wanted = [...new Set(items.map((item) => item.query))].filter((q) => !isKnown(q)).slice(0, max);
    wanted.forEach((query, i) => {
      if (i) Utilities.sleep(LOOKUP.gapMs);
      const key = placeKey_(query);
      const spot = lookUp_(query, today); // throws when both services fail, which stops the run
      delete data.places[key];     // so it goes to the end, as the newest
      data.places[key] = spot;
      Object.keys(data.places).forEach((k) => { if (data.places[k].until < today) delete data.places[k]; });
      const keys = Object.keys(data.places);
      keys.slice(0, Math.max(0, keys.length - MAX_PLACES)).forEach((k) => delete data.places[k]);
      save_('places', data.places);
    });
  } catch (error) {
    console.error('Address lookup stopped: %s', error.message); // missions still work, without a blip
  } finally {
    lock.releaseLock();
  }
}

// { lat, lng, area }, or { missed: day } when nobody knows the address.
let photonFailed = false; // once it fails, skip it for the rest of this run

function lookUp_(query, today) {
  let photon = {};
  if (!photonFailed) {
    try {
      photon = askPhoton_(query);
    } catch (error) {
      photonFailed = true;
      console.warn('Using Google instead: %s', error.message);
    }
  }
  const tidy = ({ lat, lng, area }) => ({ lat, lng, area });
  if (photon.exact) return tidy(photon);
  let google = {};
  try {
    google = askGoogle_(query);
  } catch (error) {
    if (photonFailed) throw error;
    console.warn('Google could not help: %s', error.message);
  }
  if (google.lat) return Object.assign(tidy(google), { until: addDays_(today, LOOKUP.keepGoogleDays) });
  if (photon.lat) return tidy(photon); // the right street, but not the house
  // When Photon was down, try again tomorrow instead of in two weeks.
  return { missed: photonFailed ? addDays_(today, 1 - LOOKUP.retryMissAfterDays) : today };
}

function askPhoton_(query) {
  const wanted = partsOf_(query);
  const { box, center } = LOOKUP;
  const params = { q: query, limit: 10, lat: center.lat, lon: center.lng };
  // Without a postcode, only look around Copenhagen.
  if (!wanted.postcode) params.bbox = [box.west, box.south, box.east, box.north].join(',');
  const search = Object.keys(params).map((k) => `${k}=${encodeURIComponent(params[k])}`).join('&');
  const response = UrlFetchApp.fetch(`${LOOKUP.photon}?${search}`, { muteHttpExceptions: true });
  if (response.getResponseCode() !== 200) throw new Error(`Photon answered ${response.getResponseCode()}`);
  const hits = JSON.parse(response.getContentText()).features.map((f) => ({
    lat: f.geometry.coordinates[1],
    lng: f.geometry.coordinates[0],
    country: f.properties.countrycode,
    street: f.properties.street || f.properties.name,
    number: f.properties.housenumber,
    postcode: f.properties.postcode,
    name: f.properties.name,
    district: f.properties.district || f.properties.city,
  }));
  return bestHit_(hits, wanted);
}

function askGoogle_(query) {
  const { box } = LOOKUP;
  const answer = Maps.newGeocoder().setRegion('dk').setLanguage('da')
    .setBounds(box.south, box.west, box.north, box.east).geocode(query);
  if (answer.status !== 'OK' && answer.status !== 'ZERO_RESULTS') throw new Error(`Google answered ${answer.status}`);
  const hits = (answer.results || []).map((result) => {
    const part = (type, size) => (result.address_components.find((c) => c.types.includes(type)) || {})[size || 'long_name'];
    return {
      lat: result.geometry.location.lat,
      lng: result.geometry.location.lng,
      country: part('country', 'short_name'),
      street: part('route'),
      number: part('street_number'),
      postcode: part('postal_code'),
      // Google answers an unknown place with the whole city; only a real place will do.
      name: result.types.some((t) => /^(establishment|point_of_interest|premise|park)$/.test(t)) && !result.partial_match ? query : null,
      district: part('sublocality') || part('locality'),
    };
  });
  return bestHit_(hits, partsOf_(query));
}

// "Jægersborggade 20, 2200 København N" to its parts. Anything else is a place name.
function partsOf_(query) {
  const m = query.match(/^(\D+) (\d{1,3}) ?([A-Z]?)(?:, (\d{4}) .+)?$/);
  if (m) return { street: m[1], number: m[2] + m[3], digits: m[2], postcode: m[4] };
  return { name: query.split(',')[0], postcode: (query.match(/(?<!\d)\d{4}(?= \p{Lu})/u) || [])[0] };
}

// Both services answer with something else when they don't know an address, so check
// that it is the right street or place.
function bestHit_(hits, wanted) {
  const same = (a, b) => Boolean(a && b) && plain_(a) === plain_(b);
  const right = hits.filter((h) => h.country === 'DK'
    && (!wanted.postcode || !h.postcode || h.postcode === wanted.postcode)
    && (wanted.street ? same(h.street, wanted.street) : plain_(wanted.name).length > 2 && Boolean(h.name) && plain_(h.name).startsWith(plain_(wanted.name))));
  const exact = wanted.street
    ? right.find((h) => same(h.number, wanted.number)) || right.find((h) => h.number === wanted.digits)
    : right[0];
  const hit = exact || right[0];
  if (!hit) return {};
  const round = (n) => Math.round(Number(n) * 1e5) / 1e5;
  return {
    lat: round(hit.lat),
    lng: round(hit.lng),
    area: hit.postcode ? area_(hit.postcode, hit.district) : hit.district || null,
    exact: Boolean(exact),
  };
}

// For comparing names: "Gl. Kongevej" is "Gammel Kongevej", "Allé" is "Alle".
function plain_(text) {
  return String(text).toLowerCase()
    .replace(/(?<!\p{L})gl\.? /gu, 'gammel ').replace(/(?<!\p{L})skt\.? /gu, 'sankt ')
    .normalize('NFD').replace(/[^\p{L}\d]/gu, '');
}

/* ========== Small helpers ========== */

// A short, stable fingerprint (cyrb53).
function hash_(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
