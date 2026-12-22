// Tests for apps-script/Code.gs, with stand-ins for Google's services.
// Run: node --test tests/*.test.mjs
// Every email, name and code here is made up.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mock, test } from 'node:test';
import vm from 'node:vm';
import { CODE, KEY, ME, NOW, TODAY, server } from './server.mjs';

const has = (actual, expected) => {
  assert.ok(actual, 'nothing was found');
  for (const [k, v] of Object.entries(expected)) assert.deepEqual(actual[k], v, `${k}: ${JSON.stringify(actual[k])}`);
};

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

test('only ever answers with JSON, never with a script', () => {
  const s = server();
  for (const parameter of [{ key: KEY, callback: 'missions_1' }, { callback: 'missions_1' }, { key: KEY, callback: 'alert(1)//' }]) {
    const { type, text } = s.context.doGet({ parameter });
    assert.equal(type, 'json');
    assert.equal(typeof JSON.parse(text).ok, 'boolean');
  }
});

test('only the exact key works, also not the key in another form', () => {
  const s = server();
  for (const key of [undefined, null, '', [KEY], { toString: () => KEY }, `${KEY} `, KEY.toUpperCase(), KEY.slice(0, -1), '__proto__', 'KEY']) {
    assert.deepEqual(s.get({ key, image: 'fit' }), { ok: false, error: 'unauthorized' });
  }
  s.props.set('KEY', 'short');
  assert.deepEqual(s.get({ key: 'short' }), { ok: false, error: 'unauthorized' });
});

test('when Google fails before the key is checked, nobody learns anything', () => {
  const s = server();
  s.context.PropertiesService.getScriptProperties = () => { throw new Error('Service invoked too many times'); };
  assert.equal(s.context.doGet({ parameter: {} }).text, '{"ok":false,"error":"failed"}');
  assert.equal(s.context.doPost({ parameter: { key: KEY } }).text, '{"ok":false,"error":"failed"}');
});

test('a new key, with the old one for 7 more days', () => {
  const s = server();
  const day = 86400000;
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY }] });
  assert.ok(!('oldKey' in s.get()));
  s.context.newKey();
  const key = s.props.get('KEY');
  assert.match(key, /^[0-9a-f]{40}$/);
  assert.equal(s.get({ key }).missions.length, 1);
  assert.ok(!('oldKey' in s.get({ key })), 'only the old one gets the warning');
  s.context.checkSetup();
  assert.match(s.logged(), /Old key: works until 2026-12-21 09:00\. Nothing has used it/);
  assert.equal(s.get().oldKey, '2026-12-21');
  assert.equal(s.post({}).oldKey, '2026-12-21');
  s.post({ sleep: [] });
  s.context.checkSetup();
  for (const who of ['the app', 'Missions Sync', 'Missions Sleep']) assert.ok(s.logged().includes(`- ${who} used it last on 2026-12-14 09:00`), who);
  // By accident once more: the key that everything still uses has to survive.
  s.context.newKey();
  assert.equal(s.props.get('KEY'), key);
  assert.equal(s.get().ok, true);
  s.later(7 * day - 1);
  assert.equal(s.get().ok, true);
  s.later(1);
  assert.deepEqual(s.get(), { ok: false, error: 'unauthorized' });
  assert.equal(s.get({ key }).ok, true);
  s.context.refresh();
  assert.ok(![...s.props.keys()].some((k) => k.startsWith('OLD_KEY')), 'cleaned up by the trigger');
  // Then the next one is possible, and a leaked key can be stopped right away.
  s.context.newKey();
  assert.equal(s.get({ key }).ok, true);
  s.context.removeOldKey();
  assert.deepEqual(s.get({ key }), { ok: false, error: 'unauthorized' });
  const last = s.props.get('KEY');
  assert.equal(s.get({ key: last }).ok, true);
  // Without any key, the old one doesn't work either.
  s.context.newKey();
  s.props.delete('KEY');
  assert.deepEqual(s.get({ key: last }), { ok: false, error: 'unauthorized' });
});

test('the key is never in a log or an answer', () => {
  const s = server({ mails: [{ id: 'a', from: 'Strøm <faktura@stroem.example>', subject: 'Faktura', body: 'Betal 100 kr senest 20. december', day: TODAY }] });
  const answers = [];
  const keys = [KEY];
  const everything = () => {
    for (const name of ['setup', 'checkSetup', 'explainEmails', 'explainSync', 'refresh', 'addTestMissions', 'removeTestMissions']) s.context[name]();
    for (const key of [...keys, 'wrong']) answers.push(s.get({ key }), s.get({ key, image: 'fit' }), s.post({ reminders: [] }, { key }), s.post({ image: 5 }, { key }), s.post({ sleep: 5 }, { key }));
  };
  everything();
  s.context.newKey();
  keys.push(s.props.get('KEY'));
  everything();
  s.context.newKey();
  s.context.removeOldKey();
  everything();
  s.props.delete('KEY');
  s.context.setup();
  keys.push(s.props.get('KEY'));
  everything();
  assert.equal(new Set(keys).size, 3);
  for (const key of keys) assert.ok(!JSON.stringify([s.log.console, answers]).includes(key));
});

test('too many requests in a minute have to wait, and wrong keys never lock me out', () => {
  const s = server();
  for (let i = 0; i < 500; i++) s.get({ key: `guess-${i}` });
  assert.equal(s.get().ok, true);
  s.context.checkSetup();
  assert.match(s.logged(), /Requests with a wrong key: 500 lately/);
  for (let i = 0; i < 59; i++) assert.equal(s.get().ok, true);
  assert.deepEqual(s.get(), { ok: false, error: 'busy' });
  assert.deepEqual(s.post({ reminders: [{ title: 'x' }] }), { ok: false, error: 'busy' });
  assert.deepEqual(s.get({}), { ok: false, error: 'unauthorized' }, 'and a stranger does not hear about it');
  s.later(60000);
  assert.equal(s.get().missions.length, 0);
  const down = server({ cache: false });
  for (let i = 0; i < 70; i++) assert.equal(down.get().ok, true, 'without the cache, the rest still works');
});

/* ---------- What a POST may be ---------- */

test('refuses what is not a list, and keeps what it had', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY }], events: [{ title: 'Dentist', start: TODAY }] });
  const before = s.props.get('shortcut.0');
  const send = (contents) => JSON.parse(s.context.doPost({ parameter: { key: KEY }, postData: { contents } }).text);
  const secret = 'Hemmeligvej 1';
  for (const contents of [
    `{"reminders": ${secret}`, 'null', '5', '"text"', '[]', '[[{"title":"x"}]]',
    '{"reminders":5}', '{"reminders":true}', '{"reminders":"just text"}', '{"events":[5,"x"]}', `{"reminders":[{"Title":"${secret}"}]}`, '{"reminders":[{"title":{"a":1}}]}',
    JSON.stringify({ reminders: [{ title: 'x', notes: 'x'.repeat(2000000) }] }),
    JSON.stringify({ events: Array.from({ length: 200 }, () => ({ title: '漢'.repeat(300), notes: '漢'.repeat(300) })) }),
    '{"sleep":5}', '{"image":5}', '{"image":null}', '{"image":{"stage":"__proto__"}}', '{"image":{"stage":"fit","data":5}}',
  ]) {
    const answer = send(contents);
    has(answer, { ok: false, error: 'refused' });
    assert.ok(answer.reason && answer.reason.length < 60);
  }
  assert.equal(s.props.get('shortcut.0'), before);
  assert.equal(s.get().missions.length, 2);
  assert.ok(!JSON.stringify(s.log.console).includes(secret), 'what was sent is not in the log');
  // A real day without reminders does empty the list.
  for (const empty of ['', [], [''], null, [[]]]) {
    s.post({ reminders: [{ title: 'Buy milk' }] });
    assert.equal(s.post({ reminders: empty }).ok, true);
    assert.equal(s.get().missions.length, 1, JSON.stringify(empty));
  }
});

test('a huge or deeply nested list does not keep the script busy', () => {
  const s = server();
  const start = performance.now();
  s.post({ reminders: Array.from({ length: 100000 }, () => ({ title: 'x' })) });
  let nested = [{ title: 'x' }];
  for (let i = 0; i < 1000; i++) nested = [nested];
  has(s.post({ reminders: nested }), { ok: false, error: 'refused' });
  assert.ok(performance.now() - start < 3000);
});

test('an email made to keep the rules busy does not stop the scan', () => {
  const normal = { id: 'ok', from: 'Strøm <faktura@stroem.example>', subject: 'Faktura', body: 'Beløb: 100 kr. Skal betales senest 14. december.', day: TODAY };
  const evil = ['-', '(', 'a', 'a@'].map((c, i) => ({ id: `evil-${i}`, from: `${c.repeat(100000)} <a@evil.example>`, subject: `Faktura ${c.repeat(100000)}`, body: `${c.repeat(1000000)}\nBetal 100 kr`, day: TODAY }));
  const s = server({ mails: [...evil, normal] });
  const start = performance.now();
  s.context.refresh();
  assert.ok(performance.now() - start < 3000, `${performance.now() - start} ms`);
  assert.ok(s.get().missions.some((m) => m.title.includes('Strøm')));
  // The address at the end of a long name still counts.
  const { from } = s.context.mailFrom_({ getFrom: () => evil[0].from, getSubject: () => '', getPlainBody: () => '', getDate: () => new Date(NOW), getId: () => 'x', getHeader: () => '' }, [], false);
  assert.equal(s.context.domainOf_(from), 'evil.example');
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
  const s = server();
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
  has(find('Haircut'), { category: 'barber', time: '13:30', chapter: 'afternoon', place: 'Salon Saks, Jægersborggade 20, st. tv., 2200 København N', address: 'Jægersborggade 20, 2200 København N', overdue: false, source: 'calendar' });
  has(find('Team sync'), { category: 'work', time: '09:00', place: 'Online', address: null, bonus: 200 });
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

/* ---------- Finished missions and the notification ---------- */

test('counts what is left for the notification', () => {
  const s = server();
  assert.equal(s.get().text, 'No missions. Lay low.');
  const reminders = [
    { title: 'Pay the phone bill', due: '2026-12-12' },
    { title: 'Rykker from the gym', due: '2026-12-13' },
    { title: 'Buy milk', due: TODAY },
    { title: 'Done on the phone', due: TODAY, completed: 'Yes' },
    { title: 'Next week', due: '2026-12-21' },
  ];
  has(s.post({ reminders, events: [{ title: 'Team sync', start: `${TODAY}T11:00` }] }), { ok: true, missions: 4, left: 4, stars: 3, text: '4 missions today · 3 wanted stars' });
  const { missions } = s.get();
  const id = (title) => missions.find((m) => m.title === title).id;
  const tell = (params) => s.get({ key: KEY, ...params });
  has(tell({ done: `${id('Rykker from the gym')},${id('Team sync')}` }), { left: 2, stars: 1, text: '2 missions today · 1 wanted star' });
  has(tell({ done: id('Pay the phone bill') }), { text: '1 mission today' });
  has(tell({ done: id('Pay the phone bill') }), { text: '1 mission today' }); // sent twice
  has(tell({ undone: id('Pay the phone bill') }), { text: '2 missions today · 1 wanted star' });
  assert.equal(tell({}).missions.length, 4, 'the app still gets the finished ones, for undo');
  // The Shortcut sends everything again the next time; finished missions stay finished.
  has(s.post({ reminders }), { missions: 4, left: 2, text: '2 missions today · 1 wanted star' });
});

test('keeps the game, so every browser gets the same cash and finished missions', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY }, { title: 'Clean the kitchen', due: TODAY }] });
  has(s.get(), { cash: 0, done: {} });
  const [milk, kitchen] = s.get().missions.map((m) => m.id);
  const at = '2026-12-14T07:30:00.000Z';
  const seconds = Date.parse(at) / 1000;
  const tell = (params) => s.get({ key: KEY, ...params });
  // An old mission counts for the cash, but the app doesn't need it any more.
  const first = tell({ done: `${milk}.200.${seconds},mail-old.350.1764000000` });
  has(first, { cash: 550, done: { [milk]: { at, reward: 200 } } });
  has(tell({ done: `${milk}.200.${seconds + 60}` }), { cash: 550 }); // finished in both browsers
  has(tell({ done: `${kitchen}.150.${seconds}` }), { cash: 700, left: 0 });
  has(tell({ undone: milk }), { cash: 500, left: 1, done: { [kitchen]: { at, reward: 150 } } });
  has(s.get(), { cash: 500 });
});

test('a mission stays finished under its other id', () => {
  const s = server({ now: Date.parse('2026-12-25T08:00:00Z'), mails: [
    { id: 'a', thread: 't', day: '2026-12-20', from: 'Alex <alex@example.com>', subject: 'Julefrokost 1. juledag', body: 'Kommer du?' },
  ] });
  s.context.refresh();
  has(s.get({ key: KEY, done: 'mail-a' }), { left: 0 });
  has(s.post({ events: [{ title: 'Julefrokost', start: '2026-12-25T13:00' }] }), { missions: 1, left: 0 });
});

test('finished missions need the key, a real id, and are forgotten in the end', () => {
  const s = server();
  assert.equal(s.get({ key: 'nope', done: 'mail-a' }).ok, false);
  has(s.get({ key: KEY, done: 'KEY,mail,mail-<b>,,x,mail-a.99999.1764000000,mail-a.1.2', undone: 'KEY,../KEY' }), { cash: 0 });
  assert.deepEqual([...s.props.keys()], ['KEY', 'since', `week:${TODAY}`, `boss:${TODAY}`]);
  s.props.set('done:mail-old', '2025-01-01T10:00:00.000Z 350');
  s.props.set('done:mail-new', '2026-12-01T10:00:00.000Z 200');
  s.context.refresh();
  s.context.refresh();
  has(s.get(), { cash: 550 }); // the cash stays
  assert.ok(!s.props.has('done:mail-old') && s.props.has('done:mail-new'));
});

test('the script and the app give the same number of stars', async () => {
  const { CATEGORIES, MAX_STARS, WANTED } = await import('../js/config.js');
  const inApp = Object.fromEntries(Object.entries(CATEGORIES).filter(([, c]) => c.stars).map(([name, c]) => [name, c.stars]));
  const { context } = server();
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([STARS, MAX_STARS, OVERDUE_EXTRA_DAYS, IGNORED_DAYS, NEVER_WANTED])', context)),
    [inApp, MAX_STARS, WANTED.overdueExtraDays, WANTED.ignoredDays, WANTED.never]);

  // And the same rules: every kind of mission, on every day around the limits
  const { heatOf } = await import('../js/missions.js');
  mock.timers.enable({ apis: ['Date'], now: new Date(`${TODAY}T10:00:00`) });
  try {
    let compared = 0;
    for (const category of Object.keys(CATEGORIES)) for (const source of ['reminder', 'calendar', 'email', 'heist', 'made', 'money', 'work']) {
      for (const days of [null, -3, 0, 1, 6, 7, 8, 14, 15, 40]) for (const since of [null, 7, 8, 40]) for (const payment of [false, true]) {
        const ago = (n) => (n === null ? null : context.addDays_(TODAY, -n));
        const overdue = days !== null && days > 0;
        const m = { id: 'x', aliases: [], category, source, payment, overdue, cold: overdue && days > 14, dueDate: ago(days), since: ago(since), heist: source === 'heist' ? 'The Rome Job' : null, ...(source === 'work' && { shift: { from: '09:00', to: '17:00' } }) };
        assert.equal(heatOf(m).stars, context.stars_(m, TODAY), JSON.stringify(m));
        compared += 1;
      }
    }
    assert.ok(compared > 5000);
  } finally { mock.timers.reset(); }
});

test('stars from real reminders: payments at once, a second one after a week, chores 8 days past their date', () => {
  const stars = (...reminders) => server().post({ reminders }).stars;
  assert.equal(stars({ title: 'Pay the phone bill', due: '2026-12-13' }), 1);
  assert.equal(stars({ title: 'Pay the phone bill', due: '2026-12-08' }), 1, '6 days');
  assert.equal(stars({ title: 'Pay the phone bill', due: '2026-12-07' }), 2, '7 days');
  assert.equal(stars({ title: 'Musik subscription', due: '2026-12-13' }), 1);
  assert.equal(stars({ title: 'Rykker from the gym', due: '2026-12-13' }), 2);
  assert.equal(stars({ title: 'Clean the kitchen', due: '2026-12-07' }), 0, '7 days');
  assert.equal(stars({ title: 'Clean the kitchen', due: '2026-12-06' }), 1, '8 days');
  assert.equal(stars({ title: 'Clean the kitchen', due: '2026-11-01' }), 0, 'a cold case');
  // Without a date there is no deadline, however old it is. With one, only that day counts
  assert.equal(stars({ title: 'Clean the kitchen', created: '2026-12-06T10:00:00+01:00' }), 0);
  assert.equal(stars({ title: 'Clean the kitchen', created: '2026-10-01T10:00:00+02:00' }), 0);
  assert.equal(stars({ title: 'Clean the kitchen', due: '2026-12-13', created: '2026-11-01T10:00:00+01:00' }), 0);
  assert.equal(stars({ title: 'Leg day at the gym', due: '2026-12-01' }), 0);
  assert.equal(stars({ title: 'Coffee with Robin', due: '2026-12-01' }), 0);
  assert.equal(stars(...['A', 'B', 'C'].map((name) => ({ title: `Rykker from ${name}`, due: '2026-12-01' }))), 5);
});

test('reminders finished in the app go back to the Shortcut, until it has completed them', () => {
  const s = server();
  const created = '2026-12-01T10:00:00+01:00';
  const reminders = [
    { title: ' Pay  rent', due: '2026-12-13', created }, { title: 'Call the bank', created }, { title: 'Buy milk', due: TODAY, created },
    { title: 'Done on the phone', due: TODAY, created, completed: 'Yes' },
  ];
  const events = [{ title: 'Team sync', start: `${TODAY}T11:00` }];
  assert.deepEqual(s.post({ reminders, events }).completeReminders, []);
  const id = (title) => s.get().missions.find((m) => m.title === title).id;
  s.get({ key: KEY, done: ['Pay rent', 'Call the bank', 'Team sync'].map(id).join() });
  // Exactly as they were sent, or the Shortcut can't find them
  assert.deepEqual(s.post({ reminders, events }).completeReminders, [{ title: ' Pay  rent', created }, { title: 'Call the bank', created }]);
  s.get({ key: KEY, undone: id('Call the bank') });
  assert.deepEqual(s.post({ reminders, events }).completeReminders, [{ title: ' Pay  rent', created }]);
  // Completed on the phone: not sent again, or a repeating one moves to its next date.
  assert.deepEqual(s.post({ reminders: reminders.slice(1) }).completeReminders, []);
  assert.deepEqual(s.post({ reminders: [{ ...reminders[0], due: '2027-01-13' }] }).completeReminders, []);
});

test('reminders go through the email rules', () => {
  const s = server();
  const read = (title, notes) => { s.post({ reminders: [{ title, notes }] }); return s.get().missions[0]; };
  has(read('Log in at Lowell: 450 kr…'), { title: 'Log in at Lowell: 450 kr…', category: 'debt', cost: '450 kr', overdue: false });
  const cases = [
    ['Ring til dem', 'Inkasso, sag 123. Skyldigt beløb: 1.249 kr', 'debt'], ['Betal tandlægen', 'Sidste rykker', 'debt'], ['Pay overdue phone bill', '', 'debt'],
    ['Pay rent', 'Before the 1st, to avoid debt collection', 'bill'], ['Betal elregning', '', 'bill'],
    ['Opsig Musik', '', 'subscription'], ['Musik trial ends Friday', '', 'subscription'], ['Cancel membership', '', 'subscription'], ['Update my card', '', 'subscription'],
    ['Hent min pakke', '', 'parcel'], ['Return the order', '', 'parcel'], ['Fix the bike', '', 'bike'], ['Aflever elcyklen', '', 'bike'],
    ['Coffee with Robin', '', 'plans'], ['Middag med Alex', '', 'plans'], ['Book a table', 'Dinner with Robin', 'plans'],
    ['Book tandlæge', '', 'health'], ['Buy milk', 'Robin has the invoice', 'groceries'],
    ['Buy coffee', '', 'other'], ['Pakke kufferten', '', 'travel'], ['Call mum', '', 'other'], ['Plan the trip', '', 'travel'], ['Walk with Robin', '', 'other'],
  ];
  for (const [title, notes, category] of cases) assert.equal(read(title, notes).category, category, `${title}: ${notes}`);
  has(read('Ring til dem', 'Inkasso, sag 123. Skyldigt beløb: 1.249 kr'), { cost: '1.249 kr' });
  has(read('Buy shoes', '500 kr'), { cost: '≈ 500 kr' });
});

test('reminders more than 14 days overdue are cold cases, without stars except for debt', () => {
  const s = server();
  const reminders = [
    { title: 'Sort photos', due: '2026-11-29' }, { title: 'Clean the kitchen', due: '2026-11-30' }, { title: 'Lowell', due: '2026-11-01' },
  ];
  has(s.post({ reminders }), { left: 3, stars: 4 }); // the kitchen 1, the debt 3 because it's more than a week late
  const missions = Object.fromEntries(s.get().missions.map((m) => [m.title, m]));
  has(missions['Sort photos'], { cold: true, overdue: true, chapter: 'cold' }); // 15 days
  has(missions['Clean the kitchen'], { cold: false, overdue: true, chapter: 'heat' }); // 14 days
  has(missions.Lowell, { cold: true, category: 'debt' });
});

test('a dropped mission is hidden everywhere, pays nothing, and is completed on the phone', () => {
  const s = server();
  const reminders = [{ title: 'Sort photos', due: '2026-11-01', created: 'x' }, { title: 'Buy milk', due: TODAY }];
  s.post({ reminders });
  const { id } = s.get().missions.find((m) => m.title === 'Sort photos');
  const answer = s.get({ key: KEY, done: `${id}.drop.1765500000` });
  has(answer, { cash: 0, left: 1, done: {} });
  assert.deepEqual(answer.missions.map((m) => m.title), ['Buy milk']);
  has(s.post({ reminders }), { missions: 1, left: 1, completeReminders: [{ title: 'Sort photos', created: 'x' }] });
  has(s.get({ key: KEY, undone: id }), { left: 2 });
});

/* ---------- Emails ---------- */

test('reads a haircut email from a person', () => {
  has(server().read({
    from: 'Alex <alex@example.com>',
    subject: 'Haircut on Thursday',
    body: 'Hi!\nSee you Thursday 17 December at 13:30.\nThe address is Jægersborggade 20, 2200 København N.\nIt is 350 kr.\n\nAlex',
  }), { kind: 'appointment', category: 'barber', title: 'Haircut at Alex', date: '2026-12-17', time: '13:30', place: 'Alex, Jægersborggade 20, 2200 København N', address: 'Jægersborggade 20, 2200 København N', cost: '≈ 350 kr' });
});

test('reads a Danish dentist confirmation and ignores the cancellation rules', () => {
  has(server().read({
    from: '"Tandlægerne Trianglen" <no-reply@tand.example>',
    subject: 'Bekræftelse af din tid',
    body: 'Kære patient\nAfbud skal ske senest 17. december kl. 12.00, ellers opkræves et gebyr på 250 kr.\nHvis tiden er aflyst af os, får du besked.\nDato: 18. december 2026\nTidspunkt: kl. 9.15\nAdresse: Østerbrogade 34, 1. sal, 2100 København Ø\nPris: 1.249,50 kr.',
  }), { category: 'health', title: 'Dentist at Tandlægerne Trianglen', date: '2026-12-18', time: '09:15', address: 'Østerbrogade 34, 2100 København Ø', cost: '≈ 1.250 kr', closes: undefined });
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
  }), { kind: 'parcel', category: 'parcel', title: 'Grab the Nordisk Uld parcel', date: '2026-12-20', tip: 'Pickup code: 4821', address: 'Nørrebrogade 160, 2200 København N', closes: undefined });
  assert.equal(s.read({ subject: 'Your order is ready for pickup soon', body: 'Your order will be ready at 18:00.' }), null);
  assert.equal(s.read({ subject: 'Din pakke er på vej', body: 'Når din pakke er klar til afhentning, sender vi en kode.' }), null);
  has(s.read({ subject: 'Your parcel has been collected', body: '' }), { closes: ['parcel'] });
});

test('reads unpaid bills and skips paid ones', () => {
  const s = server();
  const bill = (subject, body) => s.read({ from: 'Byens Strøm A/S <faktura@stroem.example>', subject, body });
  has(bill('Din elregning', 'Moms 128,40 kr\nBeløb at betale: 642,00 kr.\nForfaldsdato: 18-12-2026\nHvis du allerede er betalt op, se bort fra denne mail.\nTilmeld dig Betalingsservice i din bank.'),
    { kind: 'bill', category: 'bill', title: 'Pay Byens Strøm', cost: '642 kr', date: '2026-12-18' });
  has(bill('Invoice 1042', 'Amount due: DKK 1,249.00\nDue date: December 20, 2026'), { cost: '1.249 kr', date: '2026-12-20' });
  has(bill('Invoice 1043', 'Amount due: €29.50\nDue date: December 20, 2026'), { cost: '€29.50' });
  has(bill('Don’t forget to pay', 'Your payment of 349 kr is due on 18 December.'), { kind: 'bill', cost: '349 kr', date: '2026-12-18' });
  has(bill('Husleje januar', 'Huslejen på 7.500 kr. skal betales senest 1. januar 2027.'), { kind: 'bill', cost: '7.500 kr', date: '2027-01-01' });
  assert.equal(bill('Faktura', 'Beløb: 642 kr. Forfald 18. december. Beløbet trækkes automatisk.'), null);
  has(bill('Kvittering', 'Faktura 12, at betale 0 kr, 642 kr'), { closes: ['payment'] });
  assert.equal(bill('Nyt fra os', 'Se din beregning. 642 kr at betale'), null);
});

test('leaves ordinary email alone', () => {
  const s = server();
  const ignored = [
    ['Weekend?', 'It was great, 100 kr for everything. Photos attached.'],
    ['Your login code', 'Your code is 482913. It expires at 12:30.'],
    ['Invitation: Haircut @ Thu 17 Dec 2026 13:30', 'Haircut 17 December 2026 13:30'],
    ['Nyhedsbrev', 'Ny åbningstid fra 20. december kl. 10.00'],
    ['', ''],
  ];
  ignored.forEach(([subject, body]) => assert.equal(s.read({ from: 'Robin <robin@example.com>', subject, body }), null, subject));
});

test('stays fast on hostile text', () => {
  const s = server();
  const nasty = ['A', 'A.', 'A ', 'Aa ', '1', '1.', '1,', '1/', 'kr ', 'kl ', '14 dec ', 'pakke ', 'hvis ', ' ', '\n', 'tid ', 'code ', 'A1 ', "A'",
    'trial ', 'card ', 'payment ', 'bike ', 'return ', 'på fredag ', 'fredag', 'på Bar ', 'at 7 ', 'fest ', 'plan 14 dec ', 'pris ', 'inkasso ', 'on 14 dec ', 'rykker 99 kr '];
  for (const piece of nasty) {
    const body = `booking faktura forfald ordre ${piece.repeat(20000)}`;
    const start = performance.now();
    s.read({ subject: piece.repeat(200), body });
    s.thread({ subject: piece.repeat(200), body: `Skal vi spise middag? ${piece.repeat(20000)}` });
    const ms = performance.now() - start;
    assert.ok(ms < 1500, `${JSON.stringify(piece)} took ${Math.round(ms)} ms`);
  }
});

test('a mailing list about classes is not a booking', () => {
  assert.equal(server().read({ from: 'Fitness X <hej@fitness.example>', subject: 'Nye hold i januar', body: 'Book dit næste hold. Yoga 5. januar kl. 17.', bulk: true }), null);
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
  assert.match(why('Hi there', 'How are you?'), /^nothing asks you/);
  assert.match(why('Din pakke er på vej', 'Vi skriver, når din pakke er klar til afhentning.'), /ready later/);
  assert.match(why('Your order', 'Thanks for your order.'), /not say it is ready/);
  assert.match(why('Faktura', 'Beløb 100 kr. Vi har modtaget din betaling. Forfald 20. december.') || 'settles', /settles/);
  assert.match(why('Faktura', 'Beløb: 100 kr.'), /still has to be paid/);
  assert.match(why('Faktura', 'Forfald 20. december. Se beløbet i din netbank.'), /no amount found/);
  assert.match(why('Faktura', 'Beløb 100 kr. Beløbet trækkes automatisk.'), /paid automatically/);
  assert.match(why('Din tid hos frisøren', 'Vi ses 18. december.'), /barber\): found 2026-12-18, but no coming date with a time/);
  assert.match(why('Din tid hos frisøren', 'Vi ses.'), /no date found/);
  assert.match(why('Hello', 'Please confirm your email address.'), /booking word/);
  assert.match(why('Invitation: Haircut @ Thu', ''), /calendar invitation/);
});

/* ---------- Subscriptions ---------- */

const from = (name, domain) => ({ from: `${name} <no-reply@${domain || `${name.toLowerCase()}.example`}>` });

test('failed payments become "Fix your ... payment"', () => {
  const s = server();
  const cases = [
    ['Payment declined', 'We could not charge your card for $12.99. Please update your card to avoid losing access.', '$12.99'],
    ['Your payment failed', 'We will try again soon. Amount: 99 kr.', '99 kr'],
    ['Update your card', 'Your Visa card has expired.', null],
    ['Betaling afvist', 'Vi kunne ikke trække 119 kr. på dit kort. Opdater dit kort i appen.', '119 kr'],
    ['Problem med din betaling', 'Betalingen blev afvist af din bank.', null],
    ['Your invoice', 'Invoice 55, total €9.99. Your last payment was declined.', '€9.99'], // was "does not say it still has to be paid"
  ];
  for (const [subject, body, cost] of cases) {
    has(s.read({ ...from('Musik'), subject, body, bulk: true }), { kind: 'payment', category: 'subscription', title: 'Fix your Musik payment', cost, date: null });
  }
  has(s.read({ ...from('Musik'), subject: 'Payment failed', body: 'Update your card before December 20 to keep your account.' }), { date: '2026-12-20' });
});

test('keeps departments out of the name', () => {
  const s = server();
  const title = (from) => s.read({ from: `${from} <no-reply@musik.example>`, subject: 'Your payment was declined', body: 'We could not charge your card.' }).title;
  for (const from of ['Musik Transactions', 'Musik Billing', 'Musik Payments', 'Musik Notifications', 'The Musik Team', 'Musik Team',
    'Musik noreply', 'Musik No-Reply', 'no-reply Musik', 'Musik - Billing', 'Musik | Receipts', 'Musik Billing Support', 'Musik Customer Service',
    '"Musik A/S Kundeservice"', 'Transactions', 'Billing Team', 'noreply']) assert.equal(title(from), 'Fix your Musik payment', from);
  assert.equal(title('Team Nord'), 'Fix your Team Nord payment');
  assert.equal(title('Transactional Records'), 'Fix your Transactional Records payment');
});

test('trials, renewals and price increases become "Decide on ..."', () => {
  const s = server();
  const cases = [
    ['Your free trial ends soon', 'Your trial ends on 20 December 2026. After that it is 79 kr per month.', 'Decide on Film before 20 Dec', '79 kr'],
    ['Your trial ends in 3 days', 'Then you pay $9.99 a month.', 'Decide on Film before 17 Dec', '$9.99'],
    ['Your plan', 'Your subscription will renew on December 22, 2026 for €59.', 'Decide on Film before 22 Dec', '€59'],
    ['Dit abonnement fornyes', 'Abonnementet fornyes den 22. december 2026. Pris: 499 kr.', 'Decide on Film before 22 Dec', '499 kr'],
    ['Din prøveperiode udløber', 'Din prøveperiode slutter d. 18/12. Derefter koster det 99 kr. om måneden.', 'Decide on Film before 18 Dec', '99 kr'],
    ['Prisstigning på dit abonnement', 'Fra den 1. januar 2027 stiger prisen fra 79 kr. til 99 kr.', 'Decide on Film before 1 Jan', '99 kr'],
    ['We are changing our prices', 'Your membership goes from $10 to $12 starting January 5, 2027.', 'Decide on Film before 5 Jan', '$12'],
    ['Dit domæne udløber', 'Domænet udløber 20. december 2026. Forny for 99 kr.', 'Decide on Film before 20 Dec', '99 kr'],
    ['Vi hæver prisen på dit abonnement', 'Fra 1. januar stiger prisen til 169 kr.', 'Decide on Film before 1 Jan', '169 kr'],
    ['Price increase for your subscription', 'The details are in your account.', 'Decide on Film', null],
  ];
  for (const [subject, body, title, cost] of cases) {
    has(s.read({ ...from('Film'), subject, body, bulk: true }), { kind: 'renewal', category: 'subscription', title, cost });
  }
});

test('receipts and small print about subscriptions stay out', () => {
  const s = server();
  has(s.read({ ...from('Film'), subject: 'Your receipt', body: 'You paid 79 kr. Your subscription renews on 14 January 2027.' }), { closes: ['payment'] });
  has(s.read({ ...from('Film'), subject: 'Kvittering fra Film', body: 'Beløb 79 kr. Abonnementet fornyes den 14. januar 2027.' }), { closes: ['payment'] });
  has(s.read({ ...from('Film'), subject: 'Your subscription has been cancelled', body: '' }), { closes: ['renewal', 'payment'] });
  for (const [subject, body] of [
    ['New films this week', 'Ten new films. Your subscription renews automatically.'],
    ['Nyt i denne uge', 'Se nyhederne. Hvis din betaling afvises, skriver vi til dig.'],
    ['Julegaver', 'Husk at dit gavekort udløber en dag. Priserne starter ved 99 kr.'],
    ['Your subscription has been renewed', 'Enjoy another month.'],
  ]) assert.equal(s.read({ ...from('Film'), subject, body, bulk: true }), null, subject);
});

/* ---------- Bikes ---------- */

test('bike appointments, returns and payments', () => {
  const s = server();
  const shop = 'Swapfiets Store, Vesterbrogade 100, 1620 København V';
  const bike = (subject, body) => s.read({ from: 'Swapfiets <no-reply@swapfiets.example>', subject, body, bulk: true });
  has(bike('Your repair appointment is confirmed', `We will see you on Thursday 17 December at 10:30.\n${shop}`),
    { kind: 'appointment', category: 'bike', title: 'Bike repair at Swapfiets', date: '2026-12-17', time: '10:30', address: 'Vesterbrogade 100, 1620 København V' });
  has(bike('Din tid til ombytning', `Vi ses torsdag d. 17. december kl. 14.\n${shop}`), { title: 'Bike swap at Swapfiets', date: '2026-12-17', time: '14:00' });
  has(bike('Book a repair', 'Your bike needs a check-up.'), { kind: 'action', category: 'bike', title: 'Book a bike repair at Swapfiets', date: null });
  has(bike('Din cykel', 'Husk at bestille en tid. Bestil en reparation, din cykel trænger til det.'), { title: 'Book a bike repair at Swapfiets' });
  has(bike('Your subscription ends', `Please return your bike before 20 December 2026.\n${shop}`), { category: 'subscription' });
  has(bike('Return your bike', `Please return your bike before 20 December 2026.\n${shop}`), { kind: 'action', title: 'Hand in your bike at Swapfiets', date: '2026-12-20', address: 'Vesterbrogade 100, 1620 København V' });
  has(bike('Aflevering', `Du skal aflevere din cykel senest den 20. december.\n${shop}`), { title: 'Hand in your bike at Swapfiets', date: '2026-12-20' });
  has(bike('Time to swap your bike', 'Please bring your bike to the store before December 22.'), { title: 'Bike swap at Swapfiets', date: '2026-12-22' });
  has(bike('Good news', 'Your bike is ready!'), { title: 'Pick up your bike at Swapfiets' });
  has(bike('Payment failed', 'We could not collect 199 kr.'), { kind: 'payment', category: 'bike', title: 'Fix your Swapfiets payment', cost: '199 kr' });
  has(bike('Betaling afvist', 'Vi kunne ikke trække 199 kr.'), { category: 'bike', title: 'Fix your Swapfiets payment' });
  has(bike('Your repair is completed', 'Your bike has been repaired.'), { closes: ['visit', 'action'] });
  assert.equal(bike('Winter tips', 'Ride safely. If you want to return your bike, use the app.'), null);
  assert.equal(bike('Vintertips', 'Kør forsigtigt. Book nemt en reparation i appen.'), null);
});

/* ---------- Debt ---------- */

test('debt collection and reminders always become a mission', () => {
  const s = server();
  const debt = (subject, body, more) => s.read({ from: 'Kredit Nord A/S <post@kreditnord.example>', subject, body, ...more });
  const cases = [
    ['Inkassovarsel', 'Skyldigt beløb: 1.342,50 kr. Betal senest 22. december 2026.', '1.343 kr', '2026-12-22'],
    ['Rykker 2', 'Vi mangler din betaling på 742 kr. Forfaldt 1. december. Ny betalingsfrist: 18. december.', '742 kr', '2026-12-18'],
    ['Betalingspåmindelse', 'Faktura 17 på 500 kr. forfaldt den 1. december 2026.', '500 kr', '2026-12-01'],
    ['Sidste frist', 'Din regning på 300 kr. er ikke betalt. Betal inden 5 dage.', '300 kr', '2026-12-19'],
    ['Final notice', 'Your invoice of €80 is unpaid. Pay by December 19, 2026.', '€80', '2026-12-19'],
    ['Your account is overdue', 'Outstanding balance: $45.10. Please pay now.', '$45.10', null],
    ['Notice', 'Your debt has been transferred to a debt collection agency. Total: 900 kr.', '900 kr', null],
    ['Payment reminder', 'Invoice 9 for 120 kr was due on 10 December 2026.', '120 kr', '2026-12-10'],
    ['Inkasso', 'Log ind for at se din sag om manglende betaling.', null, null],
  ];
  for (const [subject, body, cost, date] of cases) {
    has(debt(subject, body), { kind: 'debt', category: 'debt', title: 'Settle your Kredit Nord debt', cost, date });
  }
});

test('small print and casual words are not debts', () => {
  const s = server();
  has(s.read({ from: 'Byens Strøm <f@stroem.example>', subject: 'Faktura', body: 'At betale: 642 kr. Forfald: 20. december.\nVed for sen betaling pålægges rykkergebyr på 100 kr, og sagen kan sendes til inkasso.' }), { kind: 'bill', cost: '642 kr' });
  for (const [subject, body] of [
    ['Sidste frist!', 'Spar 200 kr på alt. Tilbuddet slutter i aften.'],
    ['Our new collection', 'The winter collection is here. From 99 kr.'],
    ['Last reminder: 50% off', 'The sale ends tonight.'],
  ]) assert.equal(s.read({ ...from('Shop'), subject, body, bulk: true }), null, subject);
  assert.equal(s.thread({ subject: 'Mødet', body: 'Jeg rykker lige mødet lidt.' }), undefined);
});

test('a reminder replaces the bill, and paying settles both', () => {
  const org = { from: 'Byens Strøm <faktura@stroem.example>' };
  const bill = { ...org, id: 'b', day: '2026-12-03', subject: 'Faktura', body: 'At betale: 642 kr. Forfald: 10. december 2026' };
  const reminder = { ...org, id: 'r', day: '2026-12-12', subject: 'Rykker', body: 'Skyldigt beløb inkl. gebyr: 742 kr. Betal senest 13. december 2026.' };
  const missions = (...mails) => { const s = server({ mails }); s.context.refresh(); return s.get().missions; };
  has(missions(bill)[0], { category: 'bill', overdue: true });
  const both = missions(bill, reminder);
  assert.equal(both.length, 1);
  has(both[0], { id: 'mail-b', aliases: ['mail-r'], category: 'debt', title: 'Settle your Byens Strøm debt', cost: '742 kr', dueDate: '2026-12-13', overdue: true, chapter: 'heat' });
  const paid = { ...org, from: 'Byens Strøm <kvittering@mail.stroem.example>', id: 'p', day: '2026-12-13', subject: 'Betaling modtaget', body: 'Vi har modtaget 742 kr.' };
  assert.equal(missions(bill, reminder, paid).length, 0);
  assert.equal(missions(bill, reminder, { ...paid, body: 'Vi har modtaget 55 kr.' }).length, 1, 'another amount settles nothing');
  assert.equal(missions(bill, reminder, { ...paid, from: 'Anden <a@anden.example>' }).length, 1, 'nor does another company');
  assert.equal(missions({ ...paid, day: '2026-12-01' }, bill).length, 1, 'nor does an older payment');
});

/* ---------- Plans with friends ---------- */

test('finds the Christmas lunch in a reply thread', () => {
  has(server().thread(
    { from: ME, subject: 'Julefrokost 1. juledag', body: 'Hej! Skal vi holde den sammen i år?' },
    { subject: 'Re: Julefrokost 1. juledag', body: 'Ja, det bliver hyggeligt! Kl. 13 hos mig?\n\nDen man. 14. dec. 2026 kl. 09.12 skrev Me <me@example.com>:\n> Hej! Skal vi holde den sammen i år?' },
    { from: ME, subject: 'Re: Julefrokost 1. juledag', body: 'Perfekt. Hvad er adressen?' },
    { subject: 'Re: Julefrokost 1. juledag', body: 'Jægersborggade 20, 2200 København N\n\nSendt fra min iPhone' },
  ), { id: 'mail-m0', kind: 'plan', category: 'plans', title: 'Julefrokost with Alex', date: '2026-12-25', time: '13:00', address: 'Jægersborggade 20, 2200 København N' });
});

// The thread that was "over" while it was still to come: the date of a quoted email
// replaced 1. juledag, because Gmail wraps long "Den ... skrev ...:" lines.
test('dates in quoted emails do not move the plan', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const headers = [
    'Den tor. 10. dec. 2026 kl. 09.12 skrev Me <me@example.com>:',
    'Den tor. 10. dec. 2026 kl. 09.12 skrev Me Myself Example <\nme@example.com>:',
    'Den 10. dec. 2026 kl. 09.12 skrev Me Myself Example\n<me@example.com>:',
    'Me Myself Example <me@example.com> skrev den tor. 10. dec. 2026 kl.\n09.12:',
    'On Thu, Dec 10, 2026 at 9:12 AM Me Myself Example <\nme@example.com> wrote:',
    'On 10 Dec 2026, at 09.12, Me <me@example.com> wrote:',
    '________________________________\nFra: Me <me@example.com>\nSendt: 10. december 2026 09:12\nTil: Alex',
  ];
  for (const header of headers) {
    const subject = 'Re: Julefrokost 1. juledag';
    const mails = [
      { id: 'a', day: '2026-12-08', subject: 'Julefrokost 1. juledag', body: 'Hej! Kommer du?' },
      { id: 'b', day: '2026-12-10', from: ME, subject, body: 'Ja tak!' },
      { id: 'c', day: '2026-12-10', at: '10:00', subject, body: `Super!\n\n${header}\n\n> Ja tak!` },
      { id: 'd', day: '2026-12-12', subject, body: `Det bliver hyggeligt\n\n${header.replaceAll('10', '11')}\nJa tak!` },
    ].map((m) => ({ from: 'Alex <alex@example.com>', thread: 't', ...m }));
    const s = server({ now, mails });
    const { threads: [{ item, notes }] } = s.context.readInbox_(now - 14 * 86400000, {});
    has(item, { id: 'mail-a', title: 'Julefrokost with Alex', date: '2026-12-25', time: null });
    assert.equal(notes[3].skipped, undefined, 'the plans rule takes the last reply too');
    s.context.explainEmails();
    const log = s.log.console.flat().join('\n');
    assert.match(log, /UPDATES the mission: Julefrokost with Alex \(plans, 2026-12-25\)\n    => greyed out in the app from 2026-12-18, a mission on 2026-12-25/, header);
    assert.doesNotMatch(log, /=> over/);
  }
});

test('cuts off the quoted email, but nothing of the reply', () => {
  const { readable_: read } = server().context;
  const header = 'Den lør. 12. dec. 2026 kl. 10.22 skrev Alex <\nalex@example.com>:';
  assert.equal(read(`Den 25. passer fint!\n${header}\nHej`), 'Den 25. passer fint!');
  assert.equal(read(`Den 25. passer fint!\nVi ses\n${header}\nHej`), 'Den 25. passer fint!\nVi ses');
  assert.equal(read(`${header}\nHej`), '', 'an empty reply');
  assert.equal(read('Den 18. december er det:\nKl. 13'), 'Den 18. december er det:\nKl. 13');
  assert.equal(read('Fra: Alex <alex@example.com>\nDato: 12. dec. 2026\n\nMiddag?'), 'Fra: Alex <alex@example.com>\nDato: 12. dec. 2026\nMiddag?', 'a forwarded email');
});

test('only a reply about the plan moves it to another day', () => {
  const s = server();
  const date = (body) => s.thread({ subject: 'Julefrokost 1. juledag', body: 'Kommer du?' }, { subject: 'Re: Julefrokost 1. juledag', body })?.date;
  for (const body of ['Jeg handler ind i morgen.', 'Vi snakkes på lørdag!', 'Super! Jeg ringer til dig på fredag, så vi kan aftale maden']) assert.equal(date(body), '2026-12-25', body);
  for (const body of ['Kan vi sige 2. juledag i stedet?', '2. juledag?', 'Jeg kan ikke 1. juledag, hvad med 2. juledag?', 'Så siger vi 2. juledag kl. 13']) assert.equal(date(body), '2026-12-26', body);
});

test('holidays are always the coming ones', () => {
  const days = (text, day) => [...server().context.findDays_(text, day, true)].map((d) => d.day).join();
  const cases = [
    ['juleaften', '2026-12-12', '2026-12-24'], ['1. juledag', '2026-12-12', '2026-12-25'],
    ['Første juledag', '2026-12-12', '2026-12-25'], ['juledag', '2026-12-12', '2026-12-25'],
    ['2. juledag', '2026-12-12', '2026-12-26'], ['anden juledag', '2026-12-12', '2026-12-26'],
    ['nytårsaften', '2026-12-12', '2026-12-31'], ['nytårsdag', '2026-12-12', '2027-01-01'],
    ['1. juledag', '2026-12-25', '2026-12-25'], ['1. juledag', '2026-12-26', '2027-12-25'],
    ['nytårsdag', '2027-01-02', '2028-01-01'], ['juleaften', '2027-01-20', '2027-12-24'],
    ['Tak for juleaften', '2026-12-27', ''], ['1. juledag var hyggelig', '2026-12-27', ''],
  ];
  for (const [text, day, expected] of cases) assert.equal(days(text, day), expected, `${text}, said on ${day}`);
});

test('understands plans in Danish and English', () => {
  const s = server(); // TODAY is a Monday
  const plan = (subject, body) => { const i = s.thread({ subject, body }); return i && [i.title, i.date, i.time].join(' | '); };
  const cases = [
    ['Middag', 'Skal vi spise middag på lørdag kl. 18?', 'Dinner with Alex | 2026-12-19 | 18:00'],
    ['Fest', 'Jeg holder fest næste lørdag fra kl. 20', 'Party with Alex | 2026-12-26 | 20:00'],
    ['Min fødselsdag', 'Den er d. 27. december. Kom fra kl. 15!', 'Birthday with Alex | 2026-12-27 | 15:00'],
    ['Nytår', 'Skal vi fejre nytårsaften med middag kl. 7?', 'Dinner with Alex | 2026-12-31 | 19:00'],
    ['Brunch?', 'i morgen kl. 10', 'Brunch with Alex | 2026-12-15 | 10:00'],
    ['Hej', 'Vi ses juleaften!', 'Juleaften with Alex | 2026-12-24 | '],
    ['Juleaften', 'Hvad tid kommer du? Vi spiser kl. 6', 'Juleaften with Alex | 2026-12-24 | 18:00'],
    ['Re: Padel', 'Skal vi spille på torsdag kl. 19?', 'Meet Alex | 2026-12-17 | 19:00'],
    ['2. juledag', 'Frokost hos os kl. 1?', 'Lunch with Alex | 2026-12-26 | 13:00'],
    ['Dinner', 'Are you free on Friday at 7?', 'Dinner with Alex | 2026-12-18 | 19:00'],
    ['My birthday', 'Party at mine on December 19, 8 pm. Can you come?', 'Birthday with Alex | 2026-12-19 | 20:00'],
    ['Drinks tomorrow', 'See you at 5?', 'Drinks with Alex | 2026-12-15 | 17:00'],
    ['Hi', "Shall we meet on New Year's Day?", "New Year's Day with Alex | 2027-01-01 | "],
    ['Julefrokost?', 'Har du lyst?', 'Julefrokost with Alex |  | '],
    ['Lørdag d. 2. januar', 'Skal vi ses til kaffe?', 'Coffee with Alex | 2027-01-02 | '],
    ['Middag', 'Jeg kan ikke den 18. december, hvad med den 20. december?', 'Dinner with Alex | 2026-12-20 | '],
  ];
  for (const [subject, body, expected] of cases) assert.equal(plan(subject, body), expected, `${subject}: ${body}`);
});

test('keeps a friend\'s home private, but looks up public places', () => {
  const s = server();
  has(s.thread({ subject: 'Middag', body: 'På fredag hos mig kl. 18?' }), { place: 'Alex’s place', address: undefined });
  has(s.thread({ subject: 'Middag', body: 'På fredag på Restaurant Havfruen kl. 18?' }), { place: 'Restaurant Havfruen', address: 'Restaurant Havfruen' });
  has(s.thread({ subject: 'Drinks', body: 'On Friday at 8 pm, at Bar Nord on Nørrebro?' }), { place: 'Bar Nord', address: 'Bar Nord' });
  has(s.thread({ subject: 'Drinks', body: 'På fredag på Nørrebro?' }), { place: 'Nørrebro', address: undefined });
});

test('later replies move or cancel the plan', () => {
  const s = server();
  const first = { subject: 'Middag', body: 'På fredag kl. 18?' };
  has(s.thread(first, { from: ME, subject: 'Re: Middag', body: 'Kan vi sige lørdag kl. 19 i stedet?' }), { id: 'mail-m0', title: 'Dinner with Alex', date: '2026-12-19', time: '19:00' });
  has(s.thread(first, { from: ME, subject: 'Re: Middag', body: 'Ja!' }), { date: '2026-12-18', time: '18:00' });
  for (const body of ['Vi må desværre aflyse. Middagen er aflyst.', 'Jeg må melde afbud.', "Sorry, I can't make it.", 'Dinner is cancelled']) {
    assert.equal(s.thread(first, { subject: 'Re: Middag', body }), undefined, body);
  }
  has(s.thread(first, { from: 'Robin <robin@example.com>', subject: 'Re: Middag', body: "I can't make it." }), { title: 'Dinner with Alex' });
});

test('only real people make plans', () => {
  const s = server();
  const body = 'Kom til julefrokost på fredag kl. 18. Skal vi ses?';
  for (const [sender, more] of [
    ['Restaurant Havfruen <info@havfruen.example>'], ['Robin <robin@example.com>', { bulk: true }],
    ['Havfruen <havfruen@havfruen.example>'], ['Robin <robin@example.com>', { body: `${body}\nAfmeld nyhedsbrev` }],
  ]) assert.equal(s.thread({ from: sender, subject: 'Julefrokost', body, ...more }), undefined, sender);
  assert.equal(s.thread({ subject: 'Tak for sidst', body: 'Sikke en fest! Vi ses i morgen?' }), undefined);
  assert.equal(s.thread({ subject: 'Opskriften du spurgte om i går', body: 'Den er god til middag.' }), undefined);
  assert.equal(s.thread({ from: ME, subject: 'Middag', body: 'På fredag kl. 18?' }), undefined, 'nobody answered');
});

test('a plan and the same event in the calendar are one mission', () => {
  const s = server({ now: Date.parse('2026-12-25T08:00:00Z'), mails: [
    { id: 'a', thread: 't', day: '2026-12-20', from: 'Alex <alex@example.com>', subject: 'Julefrokost 1. juledag', body: 'Kommer du?' },
  ] });
  s.context.refresh();
  has(s.get().missions[0], { title: 'Julefrokost with Alex', category: 'plans', time: null });
  s.post({ events: [{ title: 'Julefrokost', start: '2026-12-25T13:00' }] });
  const { missions } = s.get();
  assert.equal(missions.length, 1);
  has(missions[0], { title: 'Julefrokost', time: '13:00', aliases: ['mail-a'] });
});

/* ---------- Other to-dos ---------- */

test('other emails that need an answer, but not logins or mailing lists', () => {
  const s = server();
  has(s.read({ ...from('Boligen'), subject: 'Svar venligst senest 18. december', body: 'Vil du beholde din plads på ventelisten?' }), { kind: 'action', category: 'other', title: 'Svar venligst senest 18. december', date: '2026-12-18' });
  has(s.read({ ...from('Library'), subject: 'Your book is overdue', body: 'Please bring it back.' }), { kind: 'action', title: 'Your book is overdue' });
  has(s.read({ ...from('Shop'), subject: 'Return your item by 20 December', body: '' }), { kind: 'action', date: '2026-12-20' });
  assert.equal(s.read({ ...from('Bank'), subject: 'Action required: verify your email', body: '' }), null);
  assert.equal(s.read({ ...from('Shop'), subject: 'Husk at handle julegaver', body: '', bulk: true }), null);
});

/* ---------- One mission per conversation ---------- */

test('later emails update the mission, and a settled one can come back', () => {
  const s = server();
  const co = from('Musik');
  const fail = { ...co, subject: 'Payment failed', body: 'We could not charge 99 kr.' };
  const again = { ...co, subject: 'Payment failed', body: 'We could not charge 99 kr. Update your card before 20 December.' };
  const paid = { ...co, subject: 'Payment received', body: 'Thanks!' };
  has(s.thread(fail, again), { id: 'mail-m0', date: '2026-12-20', cost: '99 kr' });
  assert.equal(s.thread(fail, again, paid), undefined);
  has(s.thread(fail, paid, fail), { id: 'mail-m2' });
  has(s.thread({ ...co, subject: 'Faktura', body: 'At betale 100 kr. Forfald 10. december.' }, { ...co, subject: 'Rykker', body: 'Betal nu 200 kr.' }),
    { id: 'mail-m0', kind: 'debt', cost: '200 kr', date: '2026-12-10' });
});

test('settled missions stay settled when their conversation is read again', () => {
  const co = { from: 'Musik <no-reply@musik.example>' };
  const mails = [
    { ...co, id: 'f', thread: 'one', day: '2026-12-10', subject: 'Payment failed', body: 'We could not charge 99 kr.' },
    { ...co, id: 'p', thread: 'two', day: '2026-12-11', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.' },
  ];
  const s = server({ mails });
  s.context.refresh();
  assert.equal(s.get().missions.length, 0);
  mails.splice(1, 1, { ...co, id: 'g', thread: 'one', day: '2026-12-10', at: '10:00', subject: 'Re: Payment failed', body: 'We are looking into it.' });
  s.context.refresh();
  assert.equal(s.get().missions.length, 0, 'the receipt is remembered');
});

test('booking the repair settles "Book a repair"', () => {
  const co = { from: 'Swapfiets <no-reply@swapfiets.example>' };
  const s = server({ mails: [
    { ...co, id: 'a', day: '2026-12-10', subject: 'Book a repair', body: 'Your bike needs a check-up.' },
    { ...co, id: 'b', day: '2026-12-11', subject: 'Repair confirmed', body: '14 December 2026 at 15:00' },
  ] });
  s.context.refresh();
  assert.deepEqual(s.get().missions.map((m) => m.title), ['Bike repair at Swapfiets']);
});

test('under Promotions, only payments, subscriptions and parcels count', () => {
  const s = server({ mails: [
    { ...from('Musik'), id: 'a', promo: true, day: '2026-12-13', subject: 'Payment failed', body: 'We could not charge 99 kr.' },
    { ...from('Salon'), id: 'b', promo: true, day: '2026-12-13', subject: 'Booking: frisør', body: '14. december 2026 kl. 12.00' },
  ] });
  s.context.refresh();
  assert.deepEqual(s.get().missions.map((m) => m.title), ['Fix your Musik payment']);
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
  has(after[0], { title: 'Klippetid', aliases: ['mail-a', 'mail-b'], cost: '≈ 350 kr', address: 'Jægersborggade 20, 2200 København N' });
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

test('missions appear on their day, deadlines 3 days before, and undated ones fade', () => {
  const s = server();
  const shows = (item, day) => {
    const all = { shortcut: { reminders: [], events: [] }, mail: { items: [{ id: 'i', source: 'email', title: 'T', category: 'other', org: 'o', received: '2026-12-01', ...item }] } };
    const [m] = s.context.buildMissions_(all, day);
    return m ? (m.overdue ? 'overdue' : 'shown') : 'hidden';
  };
  const on = (item, ...days) => days.map((d) => shows(item, d));
  const date = '2026-12-20';
  assert.deepEqual(on({ kind: 'bill', date }, '2026-12-16', '2026-12-17', '2026-12-20', '2026-12-21', '2027-01-25'), ['hidden', 'shown', 'shown', 'overdue', 'hidden']);
  assert.deepEqual(on({ kind: 'debt', date }, '2026-12-16', '2026-12-17', '2026-12-21', '2027-03-01'), ['hidden', 'shown', 'overdue', 'overdue']);
  assert.deepEqual(on({ kind: 'renewal', date }, '2026-12-16', '2026-12-17', '2026-12-20', '2026-12-21'), ['hidden', 'shown', 'shown', 'hidden']);
  assert.deepEqual(on({ kind: 'payment', date }, '2026-12-16', '2026-12-17', '2026-12-20', '2026-12-21', '2026-12-28'), ['hidden', 'shown', 'shown', 'overdue', 'hidden']);
  assert.deepEqual(on({ kind: 'plan', date }, '2026-12-19', '2026-12-20', '2026-12-21'), ['hidden', 'shown', 'hidden']);
  assert.deepEqual(on({ kind: 'parcel', date }, '2026-12-02', '2026-12-20', '2026-12-21'), ['shown', 'shown', 'hidden']);
  for (const kind of ['bill', 'payment', 'renewal', 'plan', 'action', 'parcel']) {
    assert.deepEqual(on({ kind }, '2026-12-07', '2026-12-08'), ['shown', 'hidden'], `${kind} fades after 7 days`);
  }
  assert.deepEqual(on({ kind: 'debt' }, '2026-12-08', '2027-03-01'), ['shown', 'shown'], 'a debt does not');
});

test('everything of the next 7 days comes along as upcoming', () => {
  const at = (day) => server({ now: Date.parse(`${day}T08:00:00Z`), mails: [
    { id: 'a', day: '2026-12-10', from: 'Alex <alex@example.com>', subject: 'Julefrokost 1. juledag', body: 'Kommer du?' },
    { id: 'b', day: '2026-12-10', from: 'Byens Strøm <faktura@stroem.example>', subject: 'Regning', body: 'At betale: 642 kr. Forfaldsdato: 25. december 2026' },
  ] });
  const titles = (day) => {
    const s = at(day);
    s.context.refresh();
    s.post({
      reminders: [{ title: 'Buy milk', due: '2026-12-25' }],
      events: [
        { title: 'Haircut', start: '2026-12-25T13:30', location: 'Jægersborggade 20, 2200 København N' },
        { title: 'Team sync', start: '2026-12-25T09:00' },
      ],
    });
    const { missions, upcoming, left } = s.get();
    assert.equal(left, missions.length, 'upcoming ones are not counted');
    return [missions, upcoming].map((list) => list.map((m) => m.title).sort().join());
  };
  assert.deepEqual(titles('2026-12-17'), ['', '']);
  const all = 'Buy milk,Haircut,Julefrokost with Alex,Pay Byens Strøm,Team sync';
  assert.deepEqual(titles('2026-12-18'), ['', all]);
  assert.deepEqual(titles('2026-12-21'), ['', all]);
  assert.deepEqual(titles('2026-12-22'), ['Pay Byens Strøm', all.replace('Pay Byens Strøm,', '')], 'a bill can be paid 3 days before');
  assert.deepEqual(titles('2026-12-24'), ['Pay Byens Strøm', all.replace('Pay Byens Strøm,', '')]);
  assert.deepEqual(titles('2026-12-25'), ['Buy milk,Haircut,Julefrokost with Alex,Pay Byens Strøm,Team sync', '']);
  const s = at('2026-12-21');
  s.post({ events: [{ title: 'Haircut', start: '2026-12-25T13:30', location: 'Jægersborggade 20, 2200 København N' }] });
  has(s.get().upcoming[0], { chapter: 'afternoon', time: '13:30', dueDate: '2026-12-25', overdue: false, address: 'Jægersborggade 20, 2200 København N' });
});

test('keeps the home address behind the key, and out of the logs', () => {
  const home = 'Eksempelvej 1, 3. tv, 1000 København K';
  const s = server();
  has(s.get(), { home: '' });
  assert.deepEqual(s.get({ key: 'nope', home }), { ok: false, error: 'unauthorized' });
  assert.ok(!s.props.has('HOME'));
  has(s.get({ key: KEY, home: ` ${home}\n` }), { home });
  has(s.get(), { home }); // not mentioned, so kept
  assert.ok(!('home' in s.post({ reminders: [] })), 'the Shortcut does not need it');
  assert.ok(!JSON.stringify(s.get({})).includes('Eksempelvej'));
  s.context.setup();
  s.context.checkSetup();
  s.context.explainEmails();
  assert.ok(!JSON.stringify(s.log.console).includes('Eksempelvej'));
  has(s.get({ key: KEY, home: '' }), { home: '' });
  assert.ok(!s.props.has('HOME'));
});

test('scans 14 days first, and only new mail after that', () => {
  const s = server();
  s.context.refresh();
  s.context.refresh();
  const [first, second] = s.log.searches.filter((q) => q.includes('-category')).map((q) => Number(q.match(/after:(\d+)/)[1]));
  assert.equal(first, NOW / 1000 - 14 * 86400);
  assert.equal(second, NOW / 1000 - 6 * 3600);
  assert.match(s.log.searches[0], /-category:promotions -category:social/);
});

test('explainEmails and checkSetup agree, and only count what is left', () => {
  // This was the confusing part: 2 "taken", 0 "found". One was over, one a cancellation.
  const old = { id: 'o', day: '2026-12-09', from: 'Salon Saks <hej@saks.example>', subject: 'Frisør 100% klar', body: '11. december kl. 12' };
  const gone = { id: 'x', day: '2026-12-10', from: 'Klinikken <hej@klinik.example>', subject: 'Din tid er aflyst', body: 'Tandlæge 20. december 2026 kl. 13.30 er aflyst.' };
  const logs = (mails) => {
    const s = server({ mails });
    const before = JSON.stringify([...s.props]);
    s.context.explainEmails();
    assert.equal(JSON.stringify([...s.props]), before, 'explaining changes nothing');
    const explained = s.log.console.map(([, ...args]) => args.join(' ')).join('\n');
    s.log.console.length = 0;
    s.context.checkSetup();
    return [explained, s.log.console.map(([, ...args]) => args.join(' ')).join('\n')];
  };
  const [none, check0] = logs([old, gone]);
  assert.match(none, /"Frisør 100% klar"[^"]+NEW MISSION[^"]+=> over/);
  assert.match(none, /"Din tid er aflyst"[^"]+SETTLES/);
  assert.match(none, /%s missions left[^\n]+ 0 {2}none/);
  assert.match(check0, /Email errands found 0/);

  const [some, check1] = logs([old, gone, booking('a', '2026-12-10'), booking('b', '2026-12-11', { body: '18. december 2026 kl. 10' }),
    { id: 'n', day: '2026-12-11', from: 'Robin <robin@example.com>', subject: 'Photos', body: 'Hi' }]);
  assert.match(some, /2026-12-10 {2}"Bekræftelse: frisør"\n {4}from Salon Saks <hej@saks\.example>\n {4}NEW MISSION: Haircut at Salon Saks \(barber, 2026-12-14, 13:30/);
  assert.match(some, /in the app now/);
  assert.match(some, /greyed out in the app now, a mission on 2026-12-18/);
  assert.match(some, /"Photos"[^"]+SKIPPED: nothing asks/);
  assert.match(some, /%s missions left[^\n]+ 2 /);
  assert.match(check1, /Email errands found 2/);
});

test('contacts no other service than the exchange rates, and clears places saved by an earlier version', () => {
  assert.doesNotMatch(CODE, /Maps\./);
  // Only the rate of a currency, with only its code in the address (the stand-in in server.mjs checks every one)
  assert.deepEqual(CODE.match(/UrlFetchApp\.\w+\([^;]*/g), ['UrlFetchApp.fetch(`${RATES_URL}?from=${currency}&to=DKK`, { muteHttpExceptions: true })']);
  assert.match(CODE, /const RATES_URL = 'https:\/\/api\.frankfurter\.app\/latest';/);
  const s = server();
  s.props.set('places', '1').set('places.0', '{}');
  s.context.refresh();
  assert.deepEqual([...s.props.keys()].sort(), ['KEY', `boss:${TODAY}`, 'mail', 'mail.0', 'since', `week:${TODAY}`]);
});

test('finds Danish addresses in running text', () => {
  const find = (text) => server().context.findAddress_(text);
  assert.equal(find('Vi ses hos Salon Saks Jægersborggade 20, kld. tv., 2200 København N Tlf. 12'), 'Jægersborggade 20, 2200 København N');
  assert.equal(find('Gammel Kongevej 100 B, 2. th, 1850 Frederiksberg C'), 'Gammel Kongevej 100 B, 1850 Frederiksberg C');
  assert.equal(find('H.C. Andersens Boulevard 2, 1553 København V'), 'H.C. Andersens Boulevard 2, 1553 København V');
  assert.equal(find('Mød op på Islands Brygge 43'), 'Islands Brygge 43');
  assert.equal(find('On December 14, 2026 Kl 13'), null);
  assert.equal(find('Order 123 was shipped'), null);
});

/* ---------- Travel ---------- */

const AIRPORT = 'Copenhagen Airport, Lufthavnsboulevarden 6, 2770 Kastrup';
const eventReader = () => {
  const s = server({ job: true }); // 14:30 on a Monday is during working hours
  return (title, location, notes) => JSON.parse(JSON.stringify(s.context.itemFromEvent_({ title, location, notes, start: `${TODAY}T14:30`, end: `${TODAY}T16:00` })));
};
// "flight SK 1234 > Rome @ Copenhagen Airport"
const ride = ({ travel: t, place, category }) => (!t ? category
  : `${t.mode}${t.departs ? '' : ' chore'}${t.number ? ` ${t.number}` : ''}${t.to ? ` > ${t.to}` : ''}${place ? ` @ ${place.split(',')[0]}` : ''}`);

test('flights leave from Copenhagen Airport, however it is written', () => {
  const read = eventReader();
  const cases = [
    [['Copenhagen → Rome'], '> Rome'], [['Copenhagen - Rome'], '> Rome'], [['CPH-FCO'], '> FCO'], [['Fra København til Rom'], '> Rom'],
    [['Flight to Rome'], '> Rome'], [['Fly til Rom kl. 14:30'], '> Rom'], [['Flight to New York Friday'], '> New York'],
    [['SK 1234'], 'SK 1234'], [['SK1234 CPH-FCO'], 'SK 1234 > FCO'], [['Flight XQ 12 to Rome'], 'XQ 12 > Rome'],
    [['Flight to Rome (SK 1234)', 'Copenhagen CPH'], 'SK 1234 > Rome'], [['Rome', 'CPH'], '> Rome'],
    [['Rome', '', 'Flight SK 1234, from CPH'], 'SK 1234 > Rome'], [['Flyrejse', '', 'København Lufthavn - Rom, SK1234'], 'SK 1234 > Rom'],
    [['Kastrup'], ''], [['CPH'], ''], [['Flight from Kastrup'], ''], [['Flight Friday'], ''],
  ];
  for (const [args, rest] of cases) assert.equal(ride(read(...args)), `flight ${rest} @ Copenhagen Airport`.replace('  ', ' '), args.join());
  has(read('Copenhagen → Rome'), { category: 'travel', place: AIRPORT, address: 'Lufthavnsboulevarden 6, 2770 Kastrup', area: 'Kastrup', tip: 'Passport · check in online', time: '14:30' });
  assert.ok(read('SK 1234').lat);
});

test('a flight back does not leave from Copenhagen', () => {
  const read = eventReader();
  for (const [args, expected] of [
    [['Rome → Copenhagen'], 'flight > Copenhagen @ Rome'], [['FCO-CPH SK1235'], 'flight SK 1235 > Copenhagen @ FCO'], [['Flight home'], 'flight > Copenhagen'],
    [['Flight to Copenhagen (SK 1235)', 'Rome FCO'], 'flight SK 1235 > Copenhagen @ Rome FCO'],
  ]) {
    const item = read(...args);
    assert.equal(ride(item), expected);
    has(item, { address: null, lat: null });
  }
});

test('trains and buses', () => {
  const read = eventReader();
  for (const [args, expected] of [
    [['Train to Malmö'], 'train > Malmö @ København H'], [['Tog til Aarhus'], 'train > Aarhus @ København H'], [['Copenhagen → Malmö'], 'train > Malmö @ København H'],
    [['Nørreport → Malmö C'], 'train > Malmö C @ Nørreport'], [['Malmö C → København H'], 'train > København H @ Malmö C'], [['Togrejse', 'Nørreport St.'], 'train @ Nørreport'],
    [['Flixbus to Berlin'], 'bus > Berlin @ Københavns Busterminal'], [['Bus to Roskilde'], 'bus > Roskilde'],
  ]) assert.equal(ride(read(...args)), expected, args.join());
});

test('something to do about a journey is not the journey', () => {
  const read = eventReader();
  for (const title of ['Book flight to Rome', 'Check in: SK 1234']) assert.equal(ride(read(title)), 'flight chore', title);
  assert.equal(ride(read('Buy train tickets')), 'train chore');
  assert.equal(ride(read('Pick up Robin from CPH')), 'flight chore @ Copenhagen Airport');
  assert.equal(ride(read('Hent mor i lufthavnen')), 'flight chore @ Copenhagen Airport');
  assert.equal(read('Pay for the flight').category, 'bill');
});

test('what only looks like travel', () => {
  const read = eventReader();
  for (const [args, category] of [
    [['Dentist', '', 'Take the bus to Nørreport'], 'health'], [['Training'], 'other'], [['Fly a kite'], 'other'], [['Alex - Robin'], 'other'], [['Case', '', 'Ref SK 1234'], 'other'],
    [['Copenhagen - Dinner'], 'plans'], [['Meeting Copenhagen - Stockholm'], 'work'], [['Order BA 250 kr'], 'other'],
  ]) assert.equal(ride(read(...args)), category, args.join());
  has(read('Dinner with Robin', 'Kastrup'), { category: 'plans', address: 'Kastrup', lat: undefined }); // the town
  has(read('Meet Robin', 'Nørreport St.'), { category: 'plans', address: 'Nørre Voldgade 13, 1358 København K', area: 'Indre By' }); // a known place helps anything
});

test('the known places are complete', () => {
  const places = JSON.parse(vm.runInContext('JSON.stringify(KNOWN_PLACES)', server().context));
  for (const p of places) {
    assert.ok(p.name && p.address && p.area && p.lat > 55 && p.lat < 56 && p.lng > 12 && p.lng < 13.5, p.name);
    for (const a of p.aliases) assert.equal(a, a.toLowerCase());
  }
});

const AIRLINE = { from: 'Fly Eksempel <hello@flyeksempel.example>' };
const TICKET_MAIL = { ...AIRLINE, subject: 'Your booking confirmation ABC123', body: 'Booked: 14 Dec 2026 09:12\nFlight SK 1234\nCopenhagen (CPH) - Rome (FCO)\n18 Dec 2026 06:25 - 08:50\nTotal: 1.249 kr\nReturn: SK 1235 Rome (FCO) - Copenhagen (CPH)\n22 Dec 2026 10:00' };

test('tickets in emails', () => {
  const s = server();
  has(s.read(TICKET_MAIL), { title: 'Flight to Rome', category: 'travel', date: '2026-12-18', time: '06:25', place: AIRPORT, travel: { mode: 'flight', departs: true, number: 'SK 1234', to: 'Rome' } });
  has(s.read({ ...AIRLINE, subject: 'Receipt and e-ticket', body: 'Thank you for your payment.\nSK1234 CPH-FCO\nDeparture 18 December 2026 at 06:25' }), { title: 'Flight to FCO', time: '06:25' });
  has(s.read({ from: 'Tog <hej@tog.example>', subject: 'Din togbillet København H - Aarhus H', body: 'Afgang 18. december kl. 08:12 fra spor 5' }), { title: 'Train to Aarhus H', time: '08:12', area: 'Vesterbro' });
  assert.equal(s.read({ ...AIRLINE, subject: 'Book your flight now: Rome from 299 kr', body: 'Fly from CPH before 18 December 2026 at 12:00', bulk: true }), null);
  has(s.read({ ...AIRLINE, subject: 'Payment for your flight booking failed', body: 'Your payment was declined. Flight SK 1234 18 December 2026 06:25' }), { kind: 'payment' });
  // A check-in email knows less, and may not erase what was known.
  has(s.thread(TICKET_MAIL, { ...AIRLINE, subject: 'Check-in is open', body: 'Flight SK 1234 leaves on 18 December at 06:40.' }), { title: 'Flight to Rome', time: '06:40', place: AIRPORT, travel: { mode: 'flight', departs: true, number: 'SK 1234', to: 'Rome' } });
  assert.equal(s.thread(TICKET_MAIL, { ...AIRLINE, subject: 'Your flight SK 1234 has been cancelled', body: 'We are sorry.' }), undefined);
});

test('a flight in the calendar and in an email is one mission, with the number', () => {
  const s = server({ mails: [{ id: 'a', day: TODAY, ...TICKET_MAIL }] });
  s.context.refresh();
  s.post({ events: [{ title: 'Copenhagen → Rome', start: '2026-12-18T06:25' }, { title: 'Flight to Oslo SK 1400', start: '2026-12-18T06:30' }] });
  const { upcoming } = s.get();
  assert.deepEqual(upcoming.map((m) => [m.title, m.travel.number, m.aliases.length]), [['Copenhagen → Rome', 'SK 1234', 1], ['Flight to Oslo SK 1400', 'SK 1400', 0]]);
});

test('a flight in the night counts for the evening before', () => {
  const s = server();
  s.post({ events: [{ title: 'Flight to Rome', start: '2026-12-15T01:30' }, { title: 'Flight to Oslo', start: '2026-12-15T09:00' }] });
  const { missions, upcoming, left } = s.get();
  assert.deepEqual([missions.map((m) => m.title), upcoming.map((m) => m.title), left], [['Flight to Rome'], ['Flight to Oslo'], 1]);
});

/* ---------- Trips ---------- */

test('an all-day event about being somewhere is a trip, not a mission', () => {
  const { context } = server();
  const read = (title, more) => { const t = context.tripFromEvent_({ title, start: '2027-03-04', end: '2027-03-07', ...more }); return t && `${t.place} ${t.from} ${t.to}`; };
  const all = 'Lisbon 2027-03-04 2027-03-07';
  for (const title of ['In Lisbon', 'In Lisbon 🌴', 'In Lisbon with Robin', 'Lisbon trip', 'Trip to Lisbon', 'Ferie i Lisbon']) assert.equal(read(title), all, title);
  assert.equal(read('Ferie', { location: 'Lisbon, Portugal' }), all);
  // How an all-day event ends differs, and so does the time zone of the phone.
  assert.equal(read('In Lisbon', { allDay: 'Yes', start: '2027-03-04T00:00:00+01:00', end: '2027-03-07T23:59:59+01:00' }), all);
  assert.equal(read('In Lisbon', { start: '2027-03-04T00:00:00+01:00', end: '2027-03-08T00:00:00+01:00' }), all);
  assert.equal(read('In Lisbon', { allDay: 'Yes', start: '2027-03-04T00:00:00+00:00', end: '2027-03-07T23:59:59+00:00' }), all);
  for (const title of ['In Copenhagen', 'In office', 'I Tivoli', 'Christmas Holiday', 'Robin ferie', 'Robin’s birthday', 'Ferie', 'in a hurry']) assert.equal(read(title), null, title);
  assert.equal(read('In Lisbon', { start: '2027-03-04T10:00', end: '2027-03-04T12:00' }), null);
});

test('a trip is remembered while it lasts, because the Shortcut stops sending it', () => {
  let now = NOW;
  const s = server();
  const at = (day) => { now = Date.parse(`${day}T08:00:00Z`); const next = server({ now }); s.props.forEach((v, k) => next.props.set(k, v)); return next; };
  const trip = { place: 'Lisbon', from: '2026-12-16', to: '2026-12-19' };
  const keep = (from) => { s.props.clear(); from.props.forEach((v, k) => s.props.set(k, v)); };
  has(s.post({ events: [{ title: 'In Lisbon', start: '2026-12-16', end: '2026-12-19' }] }), { missions: 0, left: 0 });
  has(s.get(), { trips: [trip], missions: [], upcoming: [] });
  const during = at('2026-12-18');
  during.post({ events: [] });
  assert.deepEqual(during.get().trips, [trip]);
  during.post({ reminders: [] });
  assert.deepEqual(during.get().trips, [trip]);
  const deleted = at('2026-12-15');
  deleted.post({ events: [] });
  assert.deepEqual(deleted.get().trips, [], 'deleted before it began');
  keep(during);
  const after = at('2026-12-20');
  after.post({ events: [] });
  assert.deepEqual(after.get().trips, []);
});

/* ---------- Fewer stars ---------- */

test('calendar events go through the email rules too', () => {
  const read = eventReader();
  for (const [args, category] of [
    [['Walk with Robin'], 'plans'], [['Koncert', 'Vega'], 'plans'], [['Badminton'], 'gym'], [['Massage'], 'health'], [['Robin', 'https://meet.example.com/a'], 'work'],
    [['Robin', '', 'Remember the invoice'], 'bill'], [['Hent pakke'], 'parcel'], [['Review Q1'], 'work'], [['Anna', 'Salon Saks'], 'barber'], [['Change the light bulb'], 'home'],
    [['Musik trial ends'], 'subscription'], [['Something'], 'other'],
  ]) assert.equal(read(...args).category, category, args.join());
});

/* ---------- My character ---------- */

const daysOfLog = (s) => s.get().log.days;
const dayStart = (day, time = '08:00') => Date.parse(`${day}T${time}:00Z`);
const seconds = (day, time) => dayStart(day, time) / 1000;

test('every day counts what was finished, by kind', () => {
  const s = server();
  s.get({ key: KEY, done: [
    `event-gym.300.${seconds('2026-12-14')}.gym`, `gym-2026-12-13.300.${seconds('2026-12-13')}.gym`,
    `meal-2026-12-14-1.20.${seconds('2026-12-14')}.meal`, `meal-2026-12-14-2.20.${seconds('2026-12-14')}.meal`,
    `mail-plan.250.${seconds('2026-12-13', '23:30')}.plans`, // after midnight in Copenhagen
    `mail-bill.150.${seconds('2026-12-14')}`, `mail-odd.150.${seconds('2026-12-14')}.hacker`,
  ].join() });
  const { log, done, cash } = s.get();
  // `missions` leaves out the quick buttons; `meals` are the meals by the time I logged them: both at 09:00 here.
  assert.deepEqual(log, { since: TODAY, date: TODAY, days: {
    '2026-12-13': { gym: 1 },
    '2026-12-14': { gym: 1, meal: 2, meals: ['breakfast'], missions: 4, plans: 1 },
  } });
  // What counted today comes along, also when it isn't on the list. Other finished ones don't.
  assert.deepEqual(Object.keys(done).sort(), ['event-gym', 'mail-plan', 'meal-2026-12-14-1', 'meal-2026-12-14-2']);
  assert.equal(done['event-gym'].kind, 'gym');
  assert.equal(cash, 300 + 300 + 20 + 20 + 250 + 150 + 150);
  s.get({ key: KEY, undone: 'event-gym,meal-2026-12-14-2' });
  assert.deepEqual(daysOfLog(s)[TODAY], { meal: 1, meals: ['breakfast'], missions: 3, plans: 1 });
});

test('each week keeps the wanted level when it began, and on Sunday at 20:00', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Pay the electricity bill', due: '2026-12-12' }, { title: 'Pay back Kim', due: '2026-12-11' }] });
  const { missions, weeks, stars } = s.get();
  assert.equal(stars, 2);
  assert.deepEqual(weeks, { [TODAY]: { start: 2 } });
  s.later(2 * 86400000); // Wednesday: I pay one of them
  s.get({ key: KEY, done: `${missions[0].id}.150.${seconds('2026-12-16')}.paylate` });
  s.later(4 * 86400000 + 10 * 3600000); // Sunday at 19:00 in Copenhagen
  s.context.refresh();
  assert.deepEqual(s.get().weeks[TODAY], { start: 2 });
  s.later(1.5 * 3600000); // 20:30: the trigger notes what is left
  s.context.refresh();
  assert.deepEqual(s.get().weeks[TODAY], { start: 2, end: 2, overdue: 1 }, 'the one that is left is 8 days late: 2 stars');
  s.later(86400000); // Monday: a new week, and Sunday's stays as it was
  assert.deepEqual(s.get().weeks, { [TODAY]: { start: 2, end: 2, overdue: 1 }, '2026-12-21': { start: 2 } });
  s.later(130 * 86400000);
  s.context.refresh();
  assert.ok(!s.props.has(`week:${TODAY}`));
});

test('the script and the app agree on which meal it was', async () => {
  const { mealSlot } = await import('../js/character.js');
  const { context } = server();
  for (const time of ['00:00', '06:30', '10:59', '11:00', '14:59', '15:00', '21:59', '22:00', '23:30']) {
    for (const day of ['2026-12-14', '2026-07-14']) {
      const at = new Date(`${day}T${time}:00+0${day.includes('-07-') ? 2 : 1}:00`).toISOString();
      assert.equal(context.mealOf_(at), mealSlot(at), `${day} ${time}`);
    }
  }
});

test('an invite I was in on counts as a plan once it is done', () => {
  const s = server();
  s.post({ from: 'Robin', verdict: 'MISSION | plans | today at 19 | | Dinner', time: new Date(NOW).toISOString(), app: 'WhatsApp' });
  const [invite] = s.get().invites;
  s.get({ key: KEY, invite: `${invite.id}.in.${seconds(TODAY)}` });
  s.get({ key: KEY, done: `${invite.id}.250.${seconds(TODAY, '20:00')}.plans` });
  has(daysOfLog(s)[TODAY], { plans: 1, missions: 1 });
});

test('"Clock in" is there on working days, and counts as a mission', () => {
  const s = server({ job: true });
  const { missions, left, stars } = s.get();
  has(missions[0], { id: 'work-2026-12-14', title: 'Clock in', category: 'work', chapter: 'morning', time: '09:00', overdue: false, shift: { from: '09:00', to: '17:00' }, place: null, address: null });
  assert.deepEqual([missions.length, left, stars], [1, 1, 0]);
  assert.equal(s.post({ events: [] }).text, '1 mission today');
  s.get({ key: KEY, done: `work-2026-12-14.500.${seconds(TODAY, '16:30')}.shift` });
  assert.equal(s.get().left, 0);
  assert.deepEqual(daysOfLog(s)[TODAY], { shift: 1, missions: 1 });
  const on = (day) => server({ job: true, now: dayStart(day) }).get().missions.length;
  for (const day of ['2026-12-19', '2026-12-20', '2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01']) assert.equal(on(day), 0, day);
  for (const day of ['2026-12-18', '2026-12-21', '2026-12-23', '2026-12-30']) assert.equal(on(day), 1, day);
});

test('Danish public holidays', () => {
  const { context } = server();
  // Maundy Thursday, Good Friday, Easter Monday, Ascension Day, Whit Monday
  const moving = {
    2026: ['04-02', '04-03', '04-06', '05-14', '05-25'],
    2027: ['03-25', '03-26', '03-29', '05-06', '05-17'],
    2028: ['04-13', '04-14', '04-17', '05-25', '06-05'],
  };
  for (const [year, days] of Object.entries(moving)) {
    for (const day of days) assert.ok(context.isHoliday_(`${year}-${day}`), `${year}-${day}`);
  }
  for (const day of ['2026-05-01', '2027-04-23', '2026-12-28']) assert.ok(!context.isHoliday_(day), `${day} is a normal day`); // no Store Bededag any more
});

test('trips and days off have no "Clock in", and are remembered', () => {
  for (const [event, off] of [
    [{ title: 'In Rome', start: '2026-12-14', end: '2026-12-16T23:59', allDay: 'Yes' }, 'trip'],
    [{ title: 'Ferie 🌴', start: '2026-12-14T00:00', end: '2026-12-16T23:59', allDay: 'Yes' }, 'free'],
  ]) {
    const s = server({ job: true });
    s.post({ events: [event] });
    assert.deepEqual(s.get().missions, [], off);
    assert.equal(daysOfLog(s)[TODAY].off, off);
    // The next day, the Shortcut doesn't send it any more.
    const next = (day) => { const later = server({ job: true, now: dayStart(day) }); s.props.forEach((v, k) => later.props.set(k, v)); later.post({ events: [] }); return later; };
    const second = next('2026-12-15');
    assert.deepEqual(second.get().missions, []);
    assert.deepEqual(daysOfLog(second), { '2026-12-14': { off }, '2026-12-15': { off } });
    assert.equal(next('2026-12-17').get().missions.length, 1, 'back to work');
  }
  // A day that isn't off after all
  const s = server({ job: true });
  s.post({ events: [{ title: 'Syg', start: TODAY, allDay: 'Yes' }] });
  assert.equal(s.get().missions.length, 0);
  s.post({ events: [] });
  assert.equal(s.get().missions.length, 1);
  assert.deepEqual(daysOfLog(s), {});
});

test('only my own whole days off count', () => {
  const { context } = server();
  const off = (title, more) => Boolean(context.dayOffFromEvent_({ title, start: TODAY, allDay: 'Yes', ...more }));
  for (const title of ['Ferie', 'ferie!', 'Day off', 'Fri', 'Feriefri', 'Sommerferie', 'Syg', 'Sick day', 'Vacation', 'Barns første sygedag']) assert.ok(off(title), title);
  for (const title of ['Robin ferie', 'Fri entré', 'Book ferie', 'Holiday party', 'Offsite', 'Friday']) assert.ok(!off(title), title);
  assert.ok(!off('Ferie', { start: `${TODAY}T10:00`, end: `${TODAY}T11:00`, allDay: 'No' }));
});

test('adds up the sleep of last night, without counting anything twice', () => {
  const s = server();
  const sample = (start, end, value) => ({ start, end, value });
  const night = [
    sample('2026-12-13T22:50:00+01:00', '2026-12-14T07:10:00+01:00', 'In Bed'),
    sample('2026-12-13T23:00:00+01:00', '2026-12-14T02:00:00+01:00', 'Core'),
    sample('2026-12-14T02:00:00+01:00', '2026-12-14T02:20:00+01:00', 'Awake'),
    sample('2026-12-14T02:20:00+01:00', '2026-12-14T04:00:00+01:00', 'Deep'),
    sample('2026-12-14T04:00:00+01:00', '2026-12-14T06:50:00+01:00', 'REM'),
    sample('2026-12-13T23:30:00+01:00', '2026-12-14T06:30:00+01:00', 'Asleep'), // the iPhone's own guess
    sample('2026-12-12T23:00:00+01:00', '2026-12-13T07:00:00+01:00', 'Core'),   // the night before
  ];
  // As the Shortcuts app sends a list: text, with one JSON object per line
  assert.deepEqual(s.post({ sleep: night.map((x) => JSON.stringify(x)).join('\n') }), { ok: true, sleep: 7.83, samples: 7 });
  assert.equal(daysOfLog(s)[TODAY].sleep, 7.83);
  // Danish names
  assert.equal(server().post({ sleep: [sample('2026-12-13T23:00', '2026-12-14T07:00', 'I sengen'), sample('2026-12-13T23:00', '2026-12-14T06:00', 'Kerne'), sample('2026-12-14T06:00', '2026-12-14T06:30', 'Vågen')] }).sleep, 7);
  // Nothing useful: the app asks
  for (const sleep of ['', [], [sample('2026-12-13T23:00', '2026-12-14T07:00', 'In Bed')], [sample('x', 'y', 'Core')], [sample('2026-12-13T23:00', '2026-12-14T07:00', '')]]) {
    const empty = server();
    assert.equal(empty.post({ sleep }).sleep, null);
    assert.deepEqual(daysOfLog(empty), {});
  }
});

test('sending sleep leaves the reminders and the calendar alone', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY }], events: [] });
  s.post({ sleep: [{ start: '2026-12-13T23:00', end: '2026-12-14T07:00', value: 'Core' }] });
  assert.equal(s.get().missions.length, 1);
});

test('Apple Health wins from a tap in the app', () => {
  const s = server();
  s.get({ key: KEY, sleep: '2026-12-14.5.5' });
  assert.equal(daysOfLog(s)[TODAY].sleep, 5.5);
  s.post({ sleep: [{ start: '2026-12-13T23:00', end: '2026-12-14T07:00', value: 'Core' }] });
  s.get({ key: KEY, sleep: '2026-12-14.4.5' });
  assert.equal(daysOfLog(s)[TODAY].sleep, 8);
  for (const sleep of ['2026-12-15.7', '2026-11-01.7', '2026-12-13.99', '2026-12-13.0', 'x']) s.get({ key: KEY, sleep });
  assert.deepEqual(Object.keys(daysOfLog(s)), [TODAY]);
  assert.equal(daysOfLog(s)[TODAY].sleepBy, 'health');
});

test('a night recorded in the safehouse wins from Apple Health and a tap', () => {
  const s = server();
  const health = () => s.post({ sleep: [{ start: '2026-12-13T23:00', end: '2026-12-14T07:00', value: 'Core' }] });
  health();
  s.get({ key: KEY, sleep: '2026-12-14.5.83', sleepBy: 'rec' });
  assert.deepEqual([daysOfLog(s)[TODAY].sleep, daysOfLog(s)[TODAY].sleepBy], [5.83, 'rec'], 'over Health that came first');
  health();
  s.get({ key: KEY, sleep: '2026-12-14.8.5' });
  assert.deepEqual([daysOfLog(s)[TODAY].sleep, daysOfLog(s)[TODAY].sleepBy], [5.83, 'rec'], 'and not replaced by Health or a tap after it');
  s.get({ key: KEY, sleep: '2026-12-14.6.5', sleepBy: 'rec' });
  assert.equal(daysOfLog(s)[TODAY].sleep, 6.5, 'a later recording of the same night does');
  s.get({ key: KEY, sleep: '2026-12-13.7', sleepBy: 'anything' });
  assert.equal(daysOfLog(s)['2026-12-13'].sleepBy, 'tap', 'anything else is a tap');
});

test('meals are meals, and eating with others stays a plan', () => {
  const { context } = server();
  for (const title of ['Lunch', 'Cook dinner', 'Frokost', 'Lav aftensmad', 'Dinner', 'Eat a proper lunch', 'Meal prep', 'Madpakke', 'Cook pasta', 'Cook dinner for Robin']) {
    assert.equal(context.reminderCategory_(title, ''), 'meal', title);
    assert.equal(context.eventCategory_(title, '', ''), 'meal', title);
  }
  for (const title of ['Lunch with Robin', 'Frokost med holdet', 'Team lunch', 'Julefrokost', 'Dinner at Noma', 'Birthday dinner', 'Middag hos Alex', 'Dinner Robin', 'Book dinner', 'Brunch', 'Cook with Robin']) {
    assert.equal(context.eventCategory_(title, '', ''), 'plans', title);
  }
  assert.equal(context.eventCategory_('Dinner', '', 'Restaurant Saks, Eksempelgade 1'), 'plans');
  assert.equal(context.eventCategory_('Lunch', '', 'Home'), 'meal');
  assert.equal(context.reminderCategory_('Buy milk for dinner', ''), 'groceries');
  assert.equal(context.reminderCategory_('Clean the kitchen after lunch', ''), 'home');
});

test('a skipped meal never gives a star', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Lunch', due: '2026-12-13' }, { title: 'Cook dinner', due: TODAY }], events: [{ title: 'Lunch', start: '2026-12-16T12:00' }] });
  const { missions, upcoming, stars } = s.get();
  assert.deepEqual(missions.map((m) => m.title), ['Cook dinner']);
  assert.deepEqual([stars, upcoming.map((m) => m.title).join()], [0, 'Lunch']);
});

test('the office and the name are as private as the home address', () => {
  const s = server();
  const mine = { home: 'Eksempelvej 1, 1000 København K', office: 'Eksempelvej 2, 1000 København K', name: 'Robin <b>' };
  s.get({ key: KEY, ...mine });
  has(s.get(), mine);
  assert.deepEqual(s.get({ ...mine, key: 'nope' }), { ok: false, error: 'unauthorized' });
  s.context.checkSetup();
  for (const text of Object.values(mine)) assert.ok(!JSON.stringify(s.log.console).includes(text));
  s.get({ key: KEY, office: '', name: ' ' });
  has(s.get(), { home: mine.home, office: '', name: '' });
});

/* ---------- Images in Google Drive ---------- */

const PNG = 'iVBORw0KGgo';
const image = (stage, c = 'A', start = '/9j/', length = 92000) => ({ stage, hash: c.toLowerCase().repeat(16), data: start + c.repeat(length - start.length) });
const inBin = (s) => [...s.files.values()].filter((f) => f.trashed).map((f) => f.name);

test('keeps the images in one Drive folder, as they were, and gives one at a time', () => {
  const s = server();
  const names = ['skinny', 'lean', 'normal', 'fit', 'buff', 'sunrise', 'day', 'sunset', 'night'];
  for (const name of names) s.post({ image: image(name) });
  assert.deepEqual(Object.keys(s.get().images), names);
  assert.equal(s.get().drive, true);
  assert.deepEqual(s.get({ key: KEY, image: 'fit' }), { ok: true, image: image('fit') });
  const ours = [...s.files].filter(([, f]) => f.ours);
  assert.deepEqual(ours.filter(([, f]) => !f.parent).map(([, f]) => f.name), ['Missions images'], 'one folder');
  assert.ok(ours.every(([, f]) => !f.parent || f.parent === ours[0][0]));
  assert.ok(ours.some(([, f]) => f.name === 'character-fit.jpg' && f.blob.type === 'image/jpeg') && ours.some(([, f]) => f.name === 'skyline-night.jpg'));
  assert.ok([...s.props.values(), ...s.userProps.values()].every((v) => !v.includes('/9j/')), 'not in Script Properties');
  // Big ones too, and see-through ones
  const big = image('fit', 'B', PNG, 6000000 + 4);
  assert.equal(s.post({ image: big }).images.fit, 'b'.repeat(16));
  assert.ok(s.get({ key: KEY, image: 'fit' }).image.data === s.context.Utilities.base64Encode(Buffer.from(big.data, 'base64')), 'nothing is lost');
  assert.deepEqual(inBin(s), ['character-fit.jpg'], 'the old one goes to the bin');
  s.post({ image: { stage: 'fit' } });
  assert.equal(s.get({ key: KEY, image: 'fit' }).image, null);
  assert.equal(s.get().images.fit, undefined);
  assert.deepEqual(inBin(s), ['character-fit.jpg', 'character-fit.png']);
  // Only with the key, and only images for a place that exists
  assert.deepEqual(s.get({ key: 'nope', image: 'buff' }), { ok: false, error: 'unauthorized' });
  assert.deepEqual(s.post({ image: image('lean', 'C') }, {}), { ok: false, error: 'unauthorized' });
  for (const bad of [image('huge'), { ...image('lean'), data: '<svg onload=alert(1)>' }, image('lean', 'A', '/9j/', 21000001), { ...image('lean'), hash: 'x' }]) {
    has(s.post({ image: bad }), { ok: false, error: 'refused' });
  }
  // The whole file has to be one, and a WAV begins like a WebP.
  const riff = (kind) => Buffer.concat([Buffer.from(`RIFF\x10\x20\x30\x00${kind}VP8 `, 'latin1'), Buffer.alloc(50)]).toString('base64');
  for (const data of [`${'/9j/'}${'A'.repeat(5000)}<script>`, riff('WAVE')]) has(s.post({ image: { ...image('lean'), data } }), { error: 'refused' });
  assert.equal(s.post({ image: { ...image('lean'), data: riff('WEBP') } }).ok, true);
  assert.equal(s.get({ key: KEY, image: 'private-file' }).image, null);
});

test('finds name.png that I put in the folder myself, and notices when I replace it', () => {
  const s = server();
  s.post({ image: image('day') });
  const [folder] = [...s.files].find(([, f]) => f.name === 'Missions images');
  // One elsewhere in my Drive is none of its business: touching it fails the test
  s.files.set('other-name', { name: 'name.png', parent: 'private-folder' });
  s.context.checkSetup();
  assert.match(s.logged(), /OK, in the folder "Missions images", 1 of 10 images$/m);
  const bytes = Buffer.from(`${PNG}AAAA${'B'.repeat(400)}`, 'base64');
  s.files.set('hand-made', { name: 'Name.PNG', blob: { bytes }, parent: folder, ours: true });
  s.context.checkSetup();
  assert.match(s.logged(), /2 of 10 images, the name from Name\.PNG/);
  const data = bytes.toString('base64');
  const hash = createHash('sha256').update(data).digest('hex').slice(0, 16); // as hashOf in js/images.js
  assert.equal(s.get().images.name, hash);
  assert.deepEqual(s.get({ key: KEY, image: 'name' }).image, { stage: 'name', hash, data });
  // Replaced in Drive, with the same file
  s.files.get('hand-made').blob = { bytes: Buffer.from(`${PNG}CCCC`, 'base64') };
  s.context.refresh();
  assert.notEqual(s.get().images.name, hash);
  // Not an image: it's left alone
  s.files.get('hand-made').blob = { bytes: Buffer.from('<svg onload=alert(1)>') };
  const before = s.get().images.name;
  s.context.refresh();
  assert.equal(s.get().images.name, before);
  // Deleted
  s.files.get('hand-made').trashed = true;
  s.context.refresh();
  assert.equal(s.get().images.name, undefined);
  // From the app, like the others
  assert.equal(s.post({ image: image('name', 'D', PNG) }).images.name, 'd'.repeat(16));
  assert.ok([...s.files.values()].some((f) => f.name === 'name.png' && f.parent === folder));
  s.context.refresh();
  assert.equal(s.get().images.name, createHash('sha256').update(image('name', 'D', PNG).data).digest('hex').slice(0, 16), 'the same file, read again');
});

test('never opens a file that is not in its own folder, whatever is saved', () => {
  const s = server();
  s.post({ image: image('fit') });
  for (const id of ['private-file', 'private-folder']) {
    s.props.set('image:fit', `${'a'.repeat(16)} ${id}`);
    assert.deepEqual(s.get({ key: KEY, image: 'fit' }), { ok: true, image: null });
    assert.equal(s.post({ image: { stage: 'fit' } }).ok, true);
  }
  assert.ok(!s.files.get('private-file').trashed && !s.files.get('private-folder').trashed);
  assert.ok(!s.logged().includes("isn't ours"), 'not even touched');
});

test('after I delete the folder, the next image makes a new one', () => {
  const s = server();
  s.post({ image: image('day') });
  const [, folder] = [...s.files].find(([, f]) => f.name === 'Missions images');
  folder.trashed = true;
  s.post({ image: image('night') });
  assert.equal([...s.files.values()].filter((f) => f.name === 'Missions images').length, 2);
});

test('without the permission for Drive, everything but the images works', () => {
  const s = server({ drive: false });
  // The five images of the version before are in pieces in User Properties.
  const { data, hash } = image('fit', 'A', '/9j/', 20000);
  s.props.set('image:fit', `${hash} 3`);
  for (let i = 0; i < 3; i++) s.userProps.set(`image:fit.${i}`, data.slice(i * 8000, (i + 1) * 8000));
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY }] });
  s.context.refresh();
  assert.equal(s.get().missions.length, 1);
  assert.deepEqual(s.post({ image: image('day') }), { ok: false, error: 'failed' });
  assert.equal(s.get({ key: KEY, image: 'fit' }).image.data, data, 'the old ones still work');
  s.context.checkSetup();
  assert.match(s.logged(), /Images in Google Drive: FAILED/);
  // Then I allow it.
  s.allowDrive();
  s.context.checkSetup();
  assert.match(s.logged(), /Images in Google Drive: OK, in the folder "Missions images", 1 of 10 images/);
  assert.equal(s.get({ key: KEY, image: 'fit' }).image.data, data);
  assert.equal(s.get().images.fit, hash, 'the phone has nothing to send again');
  assert.equal(s.userProps.size, 0);
});

/* ---------- Upcoming, my job, and explainSync ---------- */

test('bills, debts and subscriptions can be done 3 days early, wherever they come from', () => {
  const s = server({ now: dayStart('2026-12-13') });
  s.post({
    reminders: [{ title: 'Pay the rent', due: '2026-12-16' }, { title: 'Faktura fra Musik', due: '2026-12-17' }, { title: 'Buy milk', due: '2026-12-16T10:00' }, { title: 'Old thing', due: '2026-12-21' }],
    events: [{ title: 'Musik trial ends', start: '2026-12-16', allDay: 'Yes' }],
  });
  const { missions, upcoming, left } = s.get();
  assert.deepEqual(missions.map((m) => m.title).sort(), ['Musik trial ends', 'Pay the rent']);
  assert.deepEqual(upcoming.map((m) => [m.title, m.activeFrom]).sort(), [['Buy milk', '2026-12-16'], ['Faktura fra Musik', '2026-12-14']]);
  assert.equal(left, 2);
  assert.equal(s.post({}).text, '2 missions today');
});

test('what repeats has the same series, and the app shows the next one', () => {
  const s = server();
  const daily = (title, more) => [1, 2, 3].map((n) => ({ title, start: `2026-12-${14 + n}T07:00`, ...more }));
  s.post({ events: [...daily('Gym'), ...daily('Lunch'), { title: 'gym', start: '2026-12-20T10:00' }, { title: 'Gym', start: '2026-12-19T10:00', location: 'Eksempelgade 2, 1000 København K' }, { title: 'Flight to Rome', start: '2026-12-18T10:00' }] });
  const { upcoming } = s.get();
  assert.equal(upcoming.length, 9, 'all of them, because the phone can be offline tomorrow');
  const series = (title) => new Set(upcoming.filter((m) => m.title.toLowerCase() === title && !m.address).map((m) => m.series));
  assert.deepEqual([series('gym').size, series('lunch').size], [1, 1]);
  assert.notEqual([...series('gym')][0], [...series('lunch')][0]);
  assert.ok(!series('gym').has(upcoming.find((m) => m.address && m.category === 'gym').series), 'another place');
  assert.equal(upcoming.find((m) => m.travel).series, null);
});

test('only my own job is work', () => {
  const s = server({ job: true });
  const job = s.context.jobOf_({ mine: { job: 'Eksempel, eksempel.example', office: 'Prøvevej 2, 1000 København K' } });
  const read = (title, more) => s.context.itemFromEvent_({ title, start: `${TODAY}T14:30`, end: `${TODAY}T15:00`, ...more }, job).category;
  for (const [title, more, category] of [
    ['Meeting with Nordlys Pension', {}, 'appointment'], ['Nordlys Pension', { location: 'https://teams.example.com/x' }, 'appointment'], ['Pensionsmøde', {}, 'appointment'],
    ['Møde med banken', {}, 'appointment'], ['Banken', {}, 'appointment'], ['Advokat', {}, 'appointment'], ['Møde om forsikring', {}, 'appointment'], ['Job interview', {}, 'appointment'],
    ['Meeting with Robin', { notes: 'Your advisor at Nordlys Pension' }, 'appointment'],
    ['Pay the insurance', {}, 'bill'], ['Dentist', {}, 'health'], ['Lunch with the lawyer', {}, 'plans'],
    ['Team sync', {}, 'work'], ['1:1 Robin', {}, 'work'], ['Meeting', {}, 'work'], ['Standup', { start: `${TODAY}T19:00` }, 'work'],
    ['Meeting', { start: `${TODAY}T19:00` }, 'appointment'], ['Meeting', { start: '2026-12-19T11:00' }, 'appointment'],
    ['Pension project', { notes: 'Eksempel A/S' }, 'work'], ['Something', { organizer: 'robin@eksempel.example' }, 'work'], ['Something', { calendar: 'Eksempel' }, 'work'],
    ['Something', { location: 'Prøvevej 2' }, 'work'], ['Meeting', { location: 'Eksempelvej 1', start: `${TODAY}T19:00` }, 'appointment'], ['Christmas party', { notes: 'Eksempel A/S' }, 'plans'],
  ]) assert.equal(read(title, more), category, `${title} ${JSON.stringify(more)}`);
  const todo = (title) => s.context.itemFromReminder_({ title }).category;
  assert.deepEqual(['Call the pension fund', 'Møde med banken', 'Prepare the presentation', 'Find the insurance papers'].map(todo), ['appointment', 'appointment', 'work', 'other']);
});

test('an invitation from my work email makes the event work, without keeping its subject', () => {
  const mails = [{ id: 'i', day: '2026-12-13', from: 'Robin <robin@eksempel.example>', subject: 'Updated invitation: Pension project @ Tue 15 Dec 2026 10:00 (CET) (me@example.com)', body: '' }];
  const s = server({ mails });
  s.context.refresh();
  s.post({ events: [{ title: 'Pension project', start: '2026-12-15T10:00' }] });
  assert.equal(s.get().upcoming[0].category, 'appointment');
  has(s.get({ key: KEY, job: 'Eksempel, eksempel.example' }), { job: 'Eksempel, eksempel.example' });
  s.context.refresh();
  assert.equal(s.get().upcoming[0].category, 'work');
  assert.ok(![...s.props].some(([k, v]) => k.startsWith('mail') && v.includes('ension project')));
  assert.deepEqual(s.get({}), { ok: false, error: 'unauthorized' });
});

const pensionMail = (more) => ({ id: 'p', day: TODAY, from: 'Nordlys Pension <kontakt@nordlys.example>', subject: 'Dit møde i morgen', body: 'Vi glæder os til at se dig 15. december 2026 kl. 10.00.', ...more });

test('meetings with companies come from emails too', () => {
  const s = server();
  has(s.read(pensionMail()), { kind: 'appointment', category: 'appointment', title: 'Meeting with Nordlys Pension', date: '2026-12-15', time: '10:00' });
  has(s.read(pensionMail({ subject: 'Your meeting with Nordlys Pension', body: 'Tuesday 15 December 2026 at 10:00. It is online.' })), { category: 'appointment' });
  has(s.read(pensionMail({ subject: 'Velkommen', body: 'Din samtale er 15. december kl. 10.' })), { category: 'appointment' });
  has(s.read(pensionMail({ bulk: true })), { category: 'appointment' });
  assert.equal(s.read(pensionMail({ bulk: true, subject: 'Online møde for alle kunder', body: 'Se med 15. december kl. 10' })), null);
  assert.equal(s.read(pensionMail({ subject: 'Nyt om din pension', body: 'Renten ændres 15. december. Ring kl. 10-15.' })), null);
  has(s.read({ subject: 'Bekræftelse på reservation', body: 'Bord til 2, 15. december 2026 kl. 19.00', from: 'Spisehuset <hej@spisehuset.example>' }), { category: 'appointment', title: 'Show up at Spisehuset' });
});

test('a vague meeting in the calendar and the email about it are one appointment', () => {
  const s = server({ job: true, mails: [pensionMail()] });
  s.context.refresh();
  s.post({ events: [{ title: 'Meeting', start: '2026-12-15T10:00' }] });
  const { upcoming } = s.get();
  assert.equal(upcoming.length, 1);
  has(upcoming[0], { title: 'Meeting', category: 'appointment', aliases: ['mail-p'] });
});

test('explainSync says what became of everything, and changes nothing', () => {
  const s = server({ job: true, mails: [
    pensionMail(), pensionMail({ id: 'q', subject: 'Invitation: Pensionsmøde @ Tue 15 Dec', body: '' }), pensionMail({ id: 'r', subject: 'Invitation: Noget andet @ Tue 15 Dec', body: '' }),
    { id: 'n', day: TODAY, from: 'Robin <robin@example.com>', subject: 'Photos', body: 'Hi' }, { id: 'old', day: '2026-12-13', from: 'Robin <robin@example.com>', subject: 'Yesterday', body: 'Hi' },
  ] });
  s.context.refresh();
  s.post({
    reminders: [{ title: 'Buy milk', due: TODAY }, { title: 'Call mum', due: '2026-12-16' }, { title: 'Taxes', due: '2027-02-01' }, { title: 'Done', completed: 'Yes' }, { title: 'Photos', due: '2026-12-01' }],
    events: [
      { title: 'Pensionsmøde', start: '2026-12-15T10:00' }, { title: 'In Rome', start: '2026-12-18', end: '2026-12-19T23:59', allDay: 'Yes' }, { title: 'Ferie', start: '2026-12-18', allDay: 'Yes' },
      { title: 'Gym', start: '2026-12-16T07:00' }, { title: 'Gym', start: '2026-12-17T07:00' }, { title: 'Broken', start: 'soon' }, { title: 'Breakfast meeting', start: '2026-12-13T08:00' },
    ],
  });
  const id = s.get().missions.find((m) => m.title === 'Buy milk').id;
  s.get({ key: KEY, done: `${id}.150.${dayStart(TODAY) / 1000}`, home: 'Hemmeligvej 1, 1000 København K' });
  s.log.console.length = 0;
  const before = JSON.stringify([...s.props]);
  s.context.explainSync();
  assert.equal(JSON.stringify([...s.props]), before);
  const text = s.logged();
  assert.match(text, /Last Missions Sync: 2026-12-14 09:00\. It sent 5 reminders and 7 events/);
  for (const [head, result] of [
    ['REMINDER  "Buy milk"', 'FINISHED in the app'], ['REMINDER  "Call mum"', 'UPCOMING: greyed out, a mission on 2026-12-16, in the safehouse'], ['REMINDER  "Taxes"', 'HIDDEN: more than 7 days away\\. Greyed out from 2027-01-25'],
    ['REMINDER  "Done"', 'SKIPPED: it is already completed'], ['REMINDER  "Photos"', 'SHOWN: a mission that is overdue'],
    ['EVENT  "Pensionsmøde", 2026-12-15 10:00', 'appointment: with an outside company\\n    UPCOMING: greyed out, a mission on 2026-12-15'],
    ['EVENT  "In Rome"', 'SHOWN as a trip'], ['EVENT  "Ferie"', 'SKIPPED: a day off'], ['EVENT  "Gym", 2026-12-16', 'UPCOMING'], ['EVENT  "Gym", 2026-12-17', 'HIDDEN: it repeats, so only the next one shows, on 2026-12-16'],
    ['EVENT  "Broken"', 'SKIPPED: no start date'], ['EVENT  "Breakfast meeting"', 'SKIPPED: it is over'],
    ['EMAIL  2026-12-14  "Dit møde i morgen"', 'MERGED into "Pensionsmøde" from the calendar, which is:\\n    UPCOMING'],
    ['"Invitation: Pensionsmøde', 'that event was in the last Missions Sync'], ['"Invitation: Noget andet', 'NOT in the last Missions Sync'], ['"Photos"\\n    from', 'SKIPPED: nothing asks'],
  ]) assert.match(text, new RegExp(`${head}(?:(?!\\n\\n)[^])*${result}`), head);
  assert.doesNotMatch(text, /Yesterday|Hemmeligvej/);
});

test('tells the next working days, without holidays, trips and days off', () => {
  const s = server({ job: true, now: dayStart('2026-12-18') }); // a Friday
  s.post({ events: [
    { title: 'In Rome', start: '2026-12-21', end: '2026-12-22T23:59', allDay: 'Yes' },
    { title: 'Day off', start: '2026-12-23', allDay: 'Yes' },
  ] });
  assert.deepEqual(s.get().shifts, { from: '09:00', to: '17:00', days: [
    '2026-12-18', '2026-12-28', '2026-12-29', '2026-12-30', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11',
  ] });
  assert.deepEqual(server().get().shifts.days, [], 'without a job');
});

/* ---------- My cash ---------- */

const COSTS = [{ id: 'friend01', name: 'Pay back Robin', amount: 500, day: null }, { id: 'music001', name: 'Music', amount: 99, day: 16 }];
const withCosts = (costs) => ({ key: KEY, costs: JSON.stringify(costs) });
const plain = (value) => JSON.parse(JSON.stringify(value));

test('a purchase is taken off once, with the store, the amount and the time', () => {
  const s = server();
  const body = { store: ' Netto ', amount: 'Paid 86,50 kr. · Balance: 1.200 kr', time: `${TODAY}T08:30:00+01:00` };
  assert.deepEqual(s.post(body), { ok: true, store: 'Netto', amount: 86.5, isNew: true });
  assert.deepEqual(s.post(body), { ok: true, store: 'Netto', amount: 86.5, isNew: false }, 'a retry');
  s.post({ store: 'Netto', amount: 86.5, time: '08:45' });
  const { entries } = s.get().money;
  assert.deepEqual(entries.map(({ id, ...e }) => e), [
    { at: `${TODAY}T07:30:00.000Z`, kind: 'buy', amount: 86.5, name: 'Netto' },
    { at: `${TODAY}T07:45:00.000Z`, kind: 'buy', amount: 86.5, name: 'Netto' },
  ]);
  assert.deepEqual(s.post({ store: 'Netto', amount: '10 kr' }, { key: 'wrong' }), { ok: false, error: 'unauthorized' });
});

test('reads amounts in kroner, and refuses the rest', () => {
  const { context } = server();
  for (const [text, amount] of [['86', 86], [86.5, 86.5], ['-86.50', 86.5], ['1.249', 1249], ['1,249.00', 1249], ['1.249,5', 1249.5], ['kr 86,00', 86], ['86 kr.', 86], ['DKK 1,249.00', 1249],
    ['1 249,00 kr', 1249], ['You paid kr. 45 at Café 22', 45], ['💳 Købt for 312,50 DKK', 312.5]]) assert.deepEqual(plain(context.priced_(text)), { amount }, String(text));
  for (const text of ['', null, 'Netto', '0', '€0', '99999999 kr', { a: 1 }]) assert.throws(() => context.priced_(text), /amount/i, String(text));
});

test('a time that makes no sense is now', () => {
  const { context } = server();
  const now = `${TODAY}T08:00:00.000Z`;
  for (const value of [undefined, '', 'yesterday', '2025-01-01T10:00', '12/11/2026, 10:00', `${TODAY}T23:00`, '23:15']) assert.equal(context.purchasedAt_(value), now, String(value));
  assert.equal(context.purchasedAt_('2026-12-13T22:15'), '2026-12-13T21:15:00.000Z');
  const s = server();
  s.later(40000);
  assert.equal(s.context.purchasedAt_(`${TODAY}T09:00`), `${TODAY}T08:00:40.000Z`, 'this minute is now');
});

test('a purchase that is too big or wrong changes nothing, and is not in the log', () => {
  const s = server();
  for (const [body, reason] of [[{ store: 'x'.repeat(3000), amount: '1 kr' }, /too big/], [{ store: 'Secret shop' }, /no amount/], [{ store: 'Secret shop', amount: 'Secret' }, /no amount/]]) {
    const answer = s.post(body);
    assert.equal(answer.error, 'refused');
    assert.match(answer.reason, reason);
  }
  assert.deepEqual(s.get().money.entries, []);
  assert.doesNotMatch(s.logged(), /Secret/);
  for (let i = 0; i < 1500; i++) s.props.set(`money:buy-x${i}`, '{"at":"2026-12-14T07:00:00.000Z","kind":"buy","amount":1}');
  assert.match(s.post({ store: 'Netto', amount: '1 kr' }).reason, /Too many/);
});

test('keeps what the app changed, and undoing only marks it', () => {
  const s = server();
  const send = (...changes) => s.get({ key: KEY, money: JSON.stringify(changes) }).money.entries;
  const salary = { id: 'money-abc1', at: `${TODAY}T07:00:00.000Z`, kind: 'salary', amount: 20000, from: TODAY };
  assert.deepEqual(send(salary), [salary]);
  assert.deepEqual(send(salary), [salary], 'sent twice');
  s.post({ store: 'Netto', amount: '86 kr' });
  const buy = s.get().money.entries.at(-1);
  send({ id: buy.id, undone: true, amount: 1 });
  assert.deepEqual(s.get().money.entries.at(-1), { ...buy, undone: true });
  s.post({ store: 'Netto', amount: '86 kr' });
  assert.equal(s.get().money.entries.at(-1).undone, true, 'a retry does not bring it back');
  const before = s.get().money.entries;
  for (const bad of [{ ...salary, id: 'KEY' }, { ...salary, id: 'done:x' }, { ...salary, id: 'money-x', kind: 'buy' }, { ...salary, id: 'buy-x' }, { ...salary, id: 'money-y', amount: '5' },
    { ...salary, id: 'money-y', amount: -5 }, { ...salary, id: 'money-y', at: 'x' }, { id: 'money-none', undone: true }, null, 5]) assert.deepEqual(send(bad), before, JSON.stringify(bad));
  for (const text of ['x', '{}', 'null', '[[]]']) assert.equal(s.get({ key: KEY, money: text }).ok, true);
  assert.equal(s.props.get('KEY'), KEY);
});

test('payday is the 25th, or the last business day before it', () => {
  const { context } = server();
  assert.deepEqual(plain(context.paydays_('2026-12-14')), ['2026-11-25', '2026-12-23', '2027-01-25', '2027-02-25']);
  assert.deepEqual(plain(context.paydays_('2026-12-23')), ['2026-12-23', '2027-01-25', '2027-02-25', '2027-03-24']);
  assert.deepEqual(plain(context.paydays_('2026-12-25')), ['2026-12-23', '2027-01-25', '2027-02-25', '2027-03-24'], 'the 25th of March 2027 is Maundy Thursday');
  assert.equal(context.paydayIn_(2026, 7), '2026-07-24', 'a Saturday');
  assert.equal(context.paydayIn_(2026, 10), '2026-10-23', 'a Sunday');
  assert.deepEqual(plain(context.paydays_('2026-07-24')).slice(0, 2), ['2026-07-24', '2026-08-25']);
  // The bank closing days, and the ones that aren't
  const cases = [
    [2026, 12, '2026-12-23', '25 Dec is a Friday, and 24 Dec is closed too'],
    [2025, 12, '2025-12-23', '25 Dec is a Thursday'],
    [2027, 12, '2027-12-23', '25 Dec is a Saturday, 24 Dec a Friday'],
    [2028, 12, '2028-12-22', '25 Dec is a Monday, and the weekend before it'],
    [2027, 6, '2027-06-25', 'a normal Friday'],
    [2035, 3, '2035-03-21', 'Easter Sunday: not Good Friday or Maundy Thursday'],
    [2016, 3, '2016-03-23', 'Good Friday'],
    [2027, 3, '2027-03-24', 'Maundy Thursday'],
    [2011, 4, '2011-04-20', 'Easter Monday, with the whole Easter before it'],
    [2022, 4, '2022-04-25', 'Easter Monday is the 18th'],
    [2028, 5, '2028-05-24', 'Ascension Day'],
    [2017, 5, '2017-05-24', 'Ascension Day, a Thursday'],
    [2025, 5, '2025-05-23', 'a Sunday, and the Friday is normal'],
    [2023, 5, '2023-05-25', 'the Friday after Ascension is the 19th'],
    [2001, 5, '2001-05-23', 'the Friday after Ascension, and Ascension Day'],
    [2007, 5, '2007-05-25', 'Whit Monday is the 28th'],
    [2015, 5, '2015-05-22', 'Whit Monday'],
    [2026, 5, '2026-05-22', 'Whit Monday'],
  ];
  for (const [year, month, day, why] of cases) assert.equal(context.paydayIn_(year, month), day, `${year}-${month}: ${why}`);
  // Every bank closing day, in a year where none is in a weekend by chance
  const closed = ['2026-01-01', '2026-04-02', '2026-04-03', '2026-04-06', '2026-05-14', '2026-05-15', '2026-05-25', '2026-06-05', '2026-12-24', '2026-12-25', '2026-12-31'];
  for (const day of closed) assert.ok(context.isBankClosed_(day), day);
  for (const day of ['2026-05-01', '2026-05-13', '2026-05-26', '2026-12-23', '2026-12-28', '2026-12-30', '2027-01-04']) assert.ok(!context.isBankClosed_(day), `${day} is open`);
  assert.ok(context.isBankClosed_('2026-12-26'), 'a Saturday, and a bank closing day');
  assert.ok(!context.isHoliday_('2026-05-15'), 'the Friday after Ascension is still a working day');
});

test('the script and the app always agree about payday', async () => {
  const { context } = server();
  const { isBankClosed, paydayIn, plainPaydays } = await import('../js/money.js');
  for (let year = 1990; year <= 2200; year++) {
    for (let month = 1; month <= 12; month++) assert.equal(paydayIn(year, month), context.paydayIn_(year, month), `${year}-${month}`);
  }
  for (let day = '2000-01-01'; day < '2101-01-01'; day = context.addDays_(day, 1)) assert.equal(isBankClosed(day), context.isBankClosed_(day), day);
  for (let day = '2026-01-01'; day < '2029-01-01'; day = context.addDays_(day, 1)) assert.deepEqual(plainPaydays(day), plain(context.paydays_(day)), day);
});

test('a monthly payment goes by itself on its day, once', () => {
  const s = server();
  assert.deepEqual(JSON.parse(s.get(withCosts(COSTS)).costs), COSTS.map((c) => ({ ...c, since: TODAY })));
  assert.equal(s.get().money.entries.length, 0);
  s.later(2 * 86400000);
  s.context.refresh();
  const [entry] = s.get().money.entries;
  assert.deepEqual(entry, { id: 'fix-music001-2026-12', at: '2026-12-15T23:00:00.000Z', kind: 'fix', amount: 99, name: 'Music' });
  s.get({ key: KEY, money: JSON.stringify([{ id: entry.id, undone: true }]) });
  s.context.refresh();
  assert.deepEqual(s.get().money.entries.map((e) => e.undone), [true], 'undone stays undone');
  // Not for a day before I added it, and on the last day of a short month.
  s.get(withCosts([{ ...COSTS[1], id: 'early001', day: 3 }, { ...COSTS[1], id: 'late0001', day: 31 }]));
  s.later(75 * 86400000); // 1 March
  s.context.refresh();
  assert.deepEqual(s.get().money.entries.map((e) => e.id).sort(), ['fix-early001-2027-02', 'fix-late0001-2027-02']);
});

// A purchase that is a monthly payment. The sums are in tests/together.test.mjs, with the app
const BIKE = [{ id: 'bike01', name: 'Bike', amount: 300, day: 16 }];
const answerBill = (s, ...changes) => s.get({ key: KEY, money: JSON.stringify(changes) }).money;
const billOf = (money) => money.entries.filter((e) => e.kind === 'buy').map((e) => e.bill);

test('an answer about a monthly payment only counts when it makes sense', () => {
  const s = server();
  s.get(withCosts(BIKE));
  s.post({ store: 'Cykelhuset', amount: '300 kr', time: at('08:50') });
  const { asks, entries: [buy] } = s.get().money;
  assert.deepEqual(plain(asks), [{ id: buy.id, bills: [{ id: 'fix-bike01-2026-12', name: 'Bike' }] }]);
  for (const bill of [undefined, null, '', 7, {}, 'yes', 'fix-other1-2026-12', 'fix-bike01-2026', 'fix-bike01-2026-12 or so', 'money:x']) {
    assert.deepEqual(billOf(answerBill(s, { ...buy, bill })), [undefined], String(bill));
  }
  assert.deepEqual(billOf(answerBill(s, { id: 'buy-unknown', kind: 'buy', at: buy.at, amount: 1, bill: 'no' })), [undefined], 'and never makes a purchase');
  // The rest of the entry is what the script knew. Sent twice is the same
  const yes = { ...buy, bill: 'fix-bike01-2026-12', amount: 1, name: 'Else' };
  assert.deepEqual(answerBill(s, yes, yes).entries, [{ ...buy, bill: 'fix-bike01-2026-12' }]);
  assert.deepEqual(JSON.parse(s.props.get('billstores.0')), { bike01: ['Cykelhuset'] });
  assert.deepEqual(billOf(answerBill(s, { ...buy, bill: 'no' })), ['no']);
  assert.deepEqual(JSON.parse(s.props.get('billstores.0')), { bike01: [] });
});

test('a purchase without a store is never remembered, and a payment I undid is not asked about', () => {
  const s = server();
  s.get(withCosts(BIKE));
  s.post({ amount: '300 kr', time: at('08:50') });
  const [buy] = s.get().money.entries;
  assert.equal(buy.name, 'Purchase');
  answerBill(s, { ...buy, bill: 'fix-bike01-2026-12' });
  assert.equal(s.props.get('billstores'), undefined);
  // I took this month's away myself, so the purchase is the only one left
  const t = server();
  t.get(withCosts(BIKE));
  t.later(3 * 86400000);
  const [fix] = t.get().money.entries;
  answerBill(t, { id: fix.id, undone: true });
  t.post({ store: 'Bike', amount: '300 kr' });
  const { asks, entries } = t.get().money;
  assert.deepEqual([plain(asks), entries.filter((e) => !e.undone).map((e) => [e.kind, e.bill])], [[], [['buy', undefined]]]);
});

test('two purchases of the same payment at once: the one closest to its day is it', () => {
  const s = server();
  s.get(withCosts([{ ...BIKE[0], day: 14 }]));
  s.later(2 * 86400000);
  s.post({ store: 'Bike', amount: '300 kr', time: '2026-12-16T08:30:00+01:00' });
  s.post({ store: 'Bike', amount: '300 kr', time: '2026-12-15T08:30:00+01:00' });
  s.context.refresh();
  assert.deepEqual(s.get().money.entries.filter((e) => e.kind === 'buy').map((e) => e.bill), ['fix-bike01-2026-12', undefined]);
});

test('the purchase of a heist’s step is not a monthly payment', () => {
  const s = server();
  s.get({ ...withCosts([{ ...BIKE[0], name: 'Ferry' }]), heist: JSON.stringify({ id: 'rome01', name: 'The Rome Job', target: 9000, deadline: '2027-03-01', cut: 0, autoCut: false, steps: [{ id: 'ferry1', title: 'Book the Ferry', due: '2026-12-14', estimate: 300 }] }) });
  s.post({ store: 'Ferry', amount: '300 kr', time: at('08:50') });
  const { asks, entries } = s.get().money;
  assert.ok(entries.some((e) => e.kind === 'prep'), 'it finished the step');
  assert.deepEqual([plain(asks), billOf({ entries })], [[], [undefined]]);
});

test('a purchase stays as long as the monthly payment it was, and old ones are not asked about', () => {
  const s = server();
  s.get({ ...withCosts([...BIKE, { id: 'gym001', name: 'Gym', amount: 200, day: 20 }]), money: JSON.stringify([{ id: 'money-a', kind: 'set', amount: 5000, at: `${TODAY}T06:00:00.000Z` }]) });
  s.post({ store: 'Bike', amount: '300 kr', time: at('08:50') });
  s.post({ store: 'Kiosk', amount: '20 kr', time: at('08:51') });
  s.later(6 * 86400000);
  s.post({ store: 'Fitness', amount: '200 kr' });
  assert.equal(s.get().money.asks.length, 1);
  s.later(10 * 86400000);
  assert.equal(s.get().money.asks.length, 1, 'it still changes what I can spend');
  s.later(5 * 86400000); // 4 January
  assert.equal(s.get().money.asks.length, 1);
  s.get({ key: KEY, money: JSON.stringify([{ id: 'money-b', kind: 'set', amount: 4000, at: new Date(Date.parse(`${TODAY}T06:00:00Z`) + 21 * 86400000).toISOString() }]) });
  assert.equal(s.get().money.asks.length, 0, 'before my last balance, and more than 14 days ago');
  // On 24 February, the oldest that is kept is from 16 December: the bike's payment is kept, so its purchase of the 14th too
  s.later(51 * 86400000);
  s.context.refresh();
  const names = s.get().money.entries.filter((e) => e.at < '2026-12-17').map((e) => [e.kind, e.name]);
  assert.deepEqual(names.sort(), [['buy', 'Bike'], ['fix', 'Bike']]);
});

test('one that I pay myself is a mission, due before payday', () => {
  const s = server();
  const id = 'pay-friend01-2026-12-23';
  has(s.get(withCosts(COSTS)), { missions: [] });
  s.later(86400000 * 4);
  const [soon] = s.get().upcoming;
  has(soon, { id, title: 'Pay back Robin', category: 'bill', dueDate: '2026-12-22', activeFrom: '2026-12-19', cost: '500 kr' });
  s.later(86400000 * 3);
  assert.equal(s.get().missions[0].id, id);
  s.later(86400000 * 5); // the day after payday
  has(s.get(), { stars: 1, left: 1 });
  const paid = s.get({ key: KEY, done: `${id}.150.1797500000`, money: JSON.stringify([{ id, at: `${TODAY}T07:00:00.000Z`, kind: 'paid', amount: 500, name: 'Pay back Robin' }]) });
  has(paid, { stars: 0, left: 0, cash: 150 });
  assert.equal(paid.money.entries[0].kind, 'paid');
  assert.ok(paid.done[id]);
});

test('monthly payments that make no sense are left out', () => {
  const s = server();
  s.get(withCosts(COSTS));
  const before = s.get().costs;
  for (const costs of ['x', '{}', '5']) assert.equal(s.get({ key: KEY, costs }).costs, before);
  const [cost] = JSON.parse(s.get(withCosts([{ id: 'ok001234', name: '<b>x</b>', amount: 1.005, day: 45 }, { id: '../x', name: 'a', amount: 1 }, { id: 'ok001235', name: '', amount: 1 }, { id: 'ok001236', name: 'a', amount: '1' }, null])).costs);
  assert.deepEqual([cost.name, cost.amount, cost.day], ['<b>x</b>', 1, null]);
  assert.equal(s.get({ key: KEY, costs: '' }).costs, '');
});

test('forgets old purchases, but nothing that still counts', () => {
  const s = server();
  const put = (id, at, more) => s.props.set(`money:${id}`, JSON.stringify({ at: `${at}T10:00:00.000Z`, kind: 'buy', amount: 1, ...more }));
  put('money-vault0', '2026-01-01', { kind: 'vault' });
  put('buy-old', '2026-09-01');
  put('money-start', '2026-09-20', { kind: 'set' });
  put('buy-counts', '2026-09-21');
  s.context.refresh();
  assert.deepEqual(s.get().money.entries.map((e) => e.id), ['money-vault0', 'money-start', 'buy-counts']);
  put('money-start2', '2026-12-01', { kind: 'set' });
  s.context.refresh();
  assert.deepEqual(s.get().money.entries.map((e) => e.id), ['money-vault0', 'money-start2']);
});

test('checkSetup tells about my cash without the amounts', () => {
  const s = server();
  s.get(withCosts([{ ...COSTS[0], amount: 4321 }]));
  s.post({ store: 'Secret shop', amount: '8765 kr' });
  s.context.checkSetup();
  assert.match(s.logged(), /Cash: the next payday is 2026-12-23, 1 monthly payments, 1 purchases, the last one on 2026-12-14 09:00/);
  assert.doesNotMatch(s.logged(), /4\.?321|8\.?765|Secret shop/);
});

/* ---------- Payments that finish by themselves ---------- */

const MUSIK = { from: 'Musik <no-reply@musik.example>' };
const failedMail = (more) => ({ ...MUSIK, id: 'f', thread: 'one', day: '2026-12-12', subject: 'Payment failed', body: 'We could not charge 99 kr.', ...more });
const clearsOf = (s) => s.get().money.entries.filter((e) => e.kind === 'clear');

test('a store is the same with or without ApS, A/S, .com and the like', () => {
  const { context } = server();
  const same = [['SoundCloud', 'SOUNDCLOUD.COM'], ['SoundCloud', 'Sound Cloud'], ['Spotify AB', 'Spotify'], ['Netto', 'NETTO NØRREBRO 1234'],
    ['Byens Strøm', 'BYENS STROM A/S'], ['Ørsted', 'ORSTED'], ['Musik ApS', 'musik.dk'], ['Filmstream', 'PAYPAL *FILMSTREAM'], ['Café Ø', 'CAFE O']];
  for (const [a, b] of same) assert.ok(context.sameStore_(a, b), `${a} = ${b}`);
  const different = [['Telia', 'Telenor'], ['Netto', 'Føtex'], ['Musik', 'Musikhuset'], ['A/S', 'Netto'], ['', 'Netto'], ['Musik', ''], ['AB', 'AB']];
  for (const [a, b] of different) assert.ok(!context.sameStore_(a, b), `${a} ≠ ${b}`);
});

test('a purchase pays the payment mission of the same store, within 2 kr', () => {
  const s = server({ mails: [failedMail()] });
  s.context.refresh();
  has(s.get().missions[0], { id: 'mail-f', title: 'Fix your Musik payment', payment: true });
  has(s.get(), { left: 1 });
  assert.equal(s.post({ store: 'Netto', amount: '98 kr' }).cleared, undefined, 'another store, and not exactly the amount');
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '101,50 kr' }).cleared, undefined, '2.50 kr off');
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '101 kr' }).cleared, 'Musik');
  const got = s.get();
  has(got, { left: 0 });
  assert.equal(got.done['mail-f'].kind, 'pay');
  assert.equal(got.log.days[TODAY].pay, 1);
  const [clear] = clearsOf(s);
  has(clear, { id: 'clear-mail-f', kind: 'clear', amount: 101, name: 'Musik', mission: 'mail-f', via: 'purchase' });
  assert.equal(clear.charge, undefined, 'the purchase took the money already');
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '99 kr' }).cleared, undefined, 'only once');
  assert.equal(clearsOf(s).length, 1);
});

test('a mission without an amount takes any amount, but not when it could be two', () => {
  const one = server({ mails: [failedMail({ body: 'We could not charge your card.' })] });
  one.context.refresh();
  assert.equal(one.post({ store: 'Musik', amount: '1.249 kr' }).cleared, 'Musik');
  // Two emails from one company are one mission already (isSameMoney_), so two companies
  const shop = failedMail({ from: 'Musik Shop <no-reply@musikshop.example>', id: 'g', thread: 'two', body: 'We could not charge your card.' });
  const two = server({ mails: [failedMail({ body: 'We could not charge your card.' }), shop] });
  two.context.refresh();
  assert.equal(two.get().missions.length, 2);
  assert.equal(two.post({ store: 'MUSIK SHOP', amount: '49 kr' }).cleared, undefined, 'it is not clear which one');
  assert.equal(two.post({ store: 'Musik', amount: '49 kr' }).cleared, undefined, '"Musik" fits both too');
  // With amounts, the one that fits wins
  const amounts = server({ mails: [failedMail(), { ...shop, body: 'We could not charge 149 kr.' }] });
  amounts.context.refresh();
  assert.equal(amounts.post({ store: 'Musik', amount: '149 kr' }).cleared, 'Musik Shop');
  assert.equal(clearsOf(amounts)[0].mission, 'mail-g');
});

test('an overdue payment that is cleared is worth more, and stops the stars', () => {
  const bill = { from: 'Byens Strøm <faktura@stroem.example>', id: 'b', day: '2026-12-03', subject: 'Faktura', body: 'At betale: 642 kr. Forfald: 10. december 2026' };
  const s = server({ mails: [bill] });
  s.context.refresh();
  has(s.get(), { stars: 1, left: 1 });
  assert.equal(s.post({ store: 'BYENS STRØM A/S', amount: '642,00 kr' }).cleared, 'Byens Strøm');
  has(s.get(), { stars: 0, left: 0 });
  assert.equal(s.get().done['mail-b'].kind, 'paylate');
  has(clearsOf(s)[0], { late: true, via: 'purchase' });
});

test('a receipt in my email clears the mission and takes its amount off once', () => {
  const mails = [failedMail()];
  const s = server({ mails });
  s.context.refresh(); // receipts count from now on
  s.later(2 * 3600000);
  mails.push({ ...MUSIK, id: 'p', thread: 'two', day: TODAY, at: '09:30', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.' });
  s.context.refresh();
  s.context.refresh();
  const [clear, ...more] = clearsOf(s);
  assert.equal(more.length, 0, 'reading it again changes nothing');
  has(clear, { id: 'clear-mail-f', amount: 99, name: 'Musik', mission: 'mail-f', via: 'receipt', charge: true, at: `${TODAY}T09:30:00.000Z` });
  assert.equal(s.get().done['mail-f'].kind, 'pay');
  has(s.get(), { left: 0 });
  // Only what it needs: no subject, body or sender
  assert.deepEqual(Object.keys(JSON.parse(s.props.get('money:clear-mail-f'))).sort(), ['amount', 'at', 'charge', 'kind', 'mission', 'name', 'via']);
  // The same payment by Apple Pay, two days later, doesn't count twice
  s.later(2 * 86400000);
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '99 kr' }).cleared, undefined);
  assert.equal(clearsOf(s)[0].charge, undefined);
  // But one after more than 3 days is another payment
  s.later(2 * 86400000);
  s.post({ store: 'MUSIK.COM', amount: '99 kr', time: new Date(Date.parse(`${TODAY}T09:30:00Z`) + 4 * 86400000).toISOString() });
  assert.equal(s.get().money.entries.filter((e) => e.kind === 'buy').length, 2);
});

test('a receipt after the purchase does not count twice either', () => {
  const mails = [failedMail()];
  const s = server({ mails });
  s.context.refresh();
  s.get({ key: KEY, done: `mail-f.150.${Math.floor(NOW / 1000)}` }); // I finished it myself, so the purchase finishes nothing
  assert.equal(s.post({ store: 'Musik', amount: '99 kr' }).cleared, undefined);
  s.later(3600000);
  mails.push({ ...MUSIK, id: 'p', thread: 'two', day: TODAY, at: '08:30', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.' });
  s.context.refresh();
  has(clearsOf(s)[0], { via: 'receipt', amount: 99 });
  assert.equal(clearsOf(s)[0].charge, undefined, 'the purchase took it already');
  assert.equal(s.get().done['mail-f'].reward, 150, 'what I finished myself stays');
});

test('a receipt for a monthly payment that goes by itself takes nothing off', () => {
  const mails = [failedMail()];
  const s = server({ mails });
  s.get(withCosts([{ id: 'music001', name: 'Musik', amount: 99, day: 16 }]));
  s.context.refresh();
  s.later(3600000);
  mails.push({ ...MUSIK, id: 'p', thread: 'two', day: TODAY, at: '08:30', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.' });
  s.context.refresh();
  has(clearsOf(s)[0], { via: 'receipt', mission: 'mail-f' });
  assert.equal(clearsOf(s)[0].charge, undefined);
});

test('an undone clear stays undone, and the mission is open again', () => {
  const mails = [failedMail()];
  const s = server({ mails });
  s.context.refresh();
  s.post({ store: 'Musik', amount: '99 kr' });
  has(s.get(), { left: 0 });
  s.get({ key: KEY, undone: 'mail-f', money: JSON.stringify([{ id: 'clear-mail-f', undone: true }]) });
  has(s.get(), { left: 1 });
  assert.equal(clearsOf(s)[0].undone, true);
  assert.equal(s.post({ store: 'Musik', amount: '99 kr', time: `${TODAY}T10:00` }).cleared, undefined, 'not by itself again');
  s.later(3600000);
  mails.push({ ...MUSIK, id: 'p', thread: 'two', day: TODAY, at: '08:30', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.' });
  s.context.refresh();
  has(s.get(), { left: 1 });
  assert.equal(clearsOf(s).length, 1);
  // The app can't make one up
  s.get({ key: KEY, money: JSON.stringify([{ id: 'clear-mail-x', at: new Date(NOW).toISOString(), kind: 'clear', amount: 5 }]) });
  assert.equal(clearsOf(s).length, 1);
});

test('what I pay myself, and reminders, are never cleared by a purchase', () => {
  const s = server();
  s.get(withCosts(COSTS));
  s.post({ reminders: [{ title: 'Pay Musik', due: TODAY }] });
  s.later(86400000 * 9); // the monthly payment is a mission now
  assert.ok(s.get().missions.some((m) => m.title === 'Pay back Robin' && m.payment));
  assert.equal(s.post({ store: 'Pay back Robin', amount: '500 kr' }).cleared, undefined);
  assert.equal(s.post({ store: 'Musik', amount: '99 kr' }).cleared, undefined);
  assert.equal(clearsOf(s).length, 0);
});

/* ---------- Revolut ---------- */

// Made-up stores and amounts. It's 09:00 in Copenhagen.
const at = (time) => `${TODAY}T${time}:00+01:00`;
const revolut = (s, body, time = at('08:50'), title = 'Musikbox') => s.post({ title, body, time });
const wallet = (s, store, amount, time = at('08:50')) => s.post({ store, amount, time });
const buysOf = (s) => s.get().money.entries.filter((e) => e.kind === 'buy');

test('a Revolut payment is a purchase, with Danish numbers, and its balance is kept', () => {
  const s = server();
  has(revolut(s, '⚒ Paid 1.234,56 kr. at Musikbox\n⚠️ DKK Balance: 345,67 kr.'), { ok: true, store: 'Musikbox', amount: 1234.56, isNew: true });
  has(revolut(s, '⚒ Paid 1.234,56 kr. at Musikbox\n⚠️ DKK Balance: 345,67 kr.'), { isNew: false }, 'sent twice');
  has(buysOf(s)[0], { kind: 'buy', amount: 1234.56, name: 'Musikbox', via: 'revolut', at: `${TODAY}T07:50:00.000Z` });
  assert.deepEqual(s.get().money.revolut, [{ currency: 'DKK', balance: 345.67, at: `${TODAY}T07:50:00.000Z`, kr: 345.67 }]);
  // On one line, with the line break as text, and with the store only in the title
  has(revolut(s, '⚒ Paid 3,25 kr. at Kaffebar Nord ⚠️ DKK Balance: 343,17 kr.', at('08:52')), { store: 'Kaffebar Nord', amount: 3.25 });
  has(revolut(s, '⚒ Paid 8,15 kr. at Bager Syd\\n⚠️ DKK Balance: 335,21 kr.', at('08:53')), { store: 'Bager Syd', amount: 8.15 });
  has(revolut(s, 'Paid 1.000 kr. at', at('08:54'), 'Cykelsmed'), { store: 'Cykelsmed', amount: 1000 });
  assert.deepEqual(s.get().money.revolut, [{ currency: 'DKK', balance: 335.21, at: `${TODAY}T07:53:00.000Z`, kr: 335.21 }]);
  // An older notification doesn't replace a newer balance
  revolut(s, 'Paid 5 kr. at Kiosk\nDKK Balance: 999,00 kr.', at('08:10'));
  assert.equal(s.get().money.revolut[0].balance, 335.21);
  // Only the balance and when are kept, never the text
  assert.deepEqual(Object.keys(s.context.load_('bank', {})).sort(), ['balances', 'ignored', 'withAmount']);
  assert.doesNotMatch(JSON.stringify([...s.props]), /⚒|Paid|Balance/);
});

test('a Revolut notification that is not a payment is ignored and counted', () => {
  const s = server();
  for (const body of ['💸 You received 500,00 kr. from Alex\nDKK Balance: 800,00 kr.', 'Top-up of 200 kr. was successful', 'Get 3 months of Premium for free',
    'Your card ending in 1234 was frozen', '']) assert.deepEqual(revolut(s, body, at('08:30'), 'Revolut'), { ok: true, ignored: true }, body);
  assert.deepEqual(buysOf(s), []);
  has(s.get().money.revolut[0], { balance: 800 }, 'a balance counts from any notification');
  revolut(s, 'Paid 4,75 kr. at Kiosk\nDKK Balance: 0,00 kr.', at('08:40'));
  has(s.get().money.revolut[0], { balance: 0 });
  s.context.checkSetup();
  assert.match(s.logged(), /Revolut: 1 payment this week, 5 notifications ignored \(2 with an amount\), last at 08:40\. The balance is from 08:40/);
  assert.doesNotMatch(s.logged(), /Kiosk|Alex|Premium|800|4[.,]75/);
});

test('a Revolut notification that is wrong is refused and changes nothing', () => {
  const s = server();
  for (const [body, reason] of [
    [{ title: 'Shop', body: ['Paid 10 kr. at Secret Shop'] }, /no body/],
    [{ title: 'Shop', body: `Paid 10 kr. at ${'Secret '.repeat(300)}` }, /too big/],
    [{ title: 'Shop', body: 'Paid €0 at Secret Shop' }, /too big, or nothing/],
  ]) {
    const answer = s.post(body);
    has(answer, { ok: false, error: 'refused' });
    assert.match(answer.reason, reason);
  }
  assert.deepEqual(buysOf(s), []);
  assert.equal(s.props.has('bank'), false);
  assert.doesNotMatch(s.logged(), /Secret/);
  has(revolut(s, 'Paid 10 kr. at Kiosk'), { ok: true, isNew: true });
  assert.deepEqual(s.post({ title: 'Kiosk', body: 'Paid 10 kr. at Kiosk' }, { key: 'wrong' }), { ok: false, error: 'unauthorized' });
});

test('Wallet and Revolut about the same purchase are one, in either order, with Revolut’s name', () => {
  // Wallet first, with its own spelling of the name
  const a = server();
  has(wallet(a, 'Musikbox Eu', '3,40 kr.', at('08:50')), { isNew: true });
  has(revolut(a, '⚒ Paid 3,40 kr. at Musikbox\n⚠️ DKK Balance: 41,00 kr.', at('09:02')), { store: 'Musikbox', isNew: false, merged: true });
  has(buysOf(a)[0], { amount: 3.4, name: 'Musikbox', via: 'both', at: `${TODAY}T07:50:00.000Z` });
  assert.equal(buysOf(a).length, 1);
  has(wallet(a, 'Musikbox Eu', '3,40 kr.', at('08:50')), { isNew: false }, 'Wallet again');
  has(revolut(a, '⚒ Paid 3,40 kr. at Musikbox', at('09:02')), { isNew: false }, 'Revolut again');
  assert.equal(buysOf(a).length, 1);
  // Revolut first
  const b = server();
  revolut(b, 'Paid 6,30 kr. at Lydbog.com', at('08:40'));
  has(wallet(b, 'LYDBOG APS', '6,29 kr', at('08:52')), { store: 'Lydbog.com', merged: true }, 'within 1 øre and 12 minutes');
  has(buysOf(b)[0], { name: 'Lydbog.com', via: 'both' });
  assert.equal(buysOf(b).length, 1);
  // Names that don't fit: one only within 3 minutes
  const c = server();
  revolut(c, 'Paid 49 kr. at Kaffebar Nord', at('08:30'));
  has(wallet(c, 'SUMUP *KBN 1234', '49,00 kr.', at('08:32')), { merged: true });
  revolut(c, 'Paid 49 kr. at Kaffebar Nord', at('08:40'));
  has(wallet(c, 'SUMUP *KBN 1234', '49,00 kr.', at('08:45')), { isNew: true }, '5 minutes, and another name');
  assert.equal(buysOf(c).length, 3);
  // Too far apart, another amount, or both from Wallet: two purchases
  const d = server();
  revolut(d, 'Paid 30 kr. at Bager Syd', at('08:00'));
  has(wallet(d, 'Bager Syd', '30 kr', at('08:20')), { isNew: true }, '20 minutes');
  has(wallet(d, 'Bager Syd', '30,05 kr', at('08:01')), { isNew: true }, '5 øre off');
  has(wallet(d, 'Bager Syd', '30 kr', at('08:21')), { isNew: true }, 'two coffees from Wallet');
  assert.equal(buysOf(d).length, 4);
});

test('undoing a purchase from both undoes it once, also when the second comes later', () => {
  const s = server();
  wallet(s, 'Musikbox Eu', '12 kr', at('08:50'));
  const [buy] = buysOf(s);
  s.get({ key: KEY, money: JSON.stringify([{ id: buy.id, undone: true }]) });
  has(revolut(s, 'Paid 12,00 kr. at Musikbox', at('08:55')), { merged: true });
  has(buysOf(s)[0], { id: buy.id, undone: true, name: 'Musikbox', via: 'both' });
  assert.equal(buysOf(s).length, 1);
  // And the other way: merged first, then undone
  const t = server();
  revolut(t, 'Paid 12,00 kr. at Musikbox', at('08:50'));
  wallet(t, 'Musikbox Eu', '12 kr', at('08:51'));
  const [both] = buysOf(t);
  t.get({ key: KEY, money: JSON.stringify([{ id: both.id, undone: true }]) });
  has(buysOf(t)[0], { undone: true, via: 'both' });
  has(wallet(t, 'Musikbox Eu', '12 kr', at('08:51')), { isNew: false });
  assert.equal(buysOf(t).length, 1);
});

test('a Revolut payment clears a payment mission, like one from Wallet', () => {
  const s = server({ mails: [failedMail()] });
  s.context.refresh();
  has(s.get().missions[0], { title: 'Fix your Musik payment', payment: true });
  has(revolut(s, '⚒ Paid 99,00 kr. at Musik\n⚠️ DKK Balance: 1.000,00 kr.', at('08:55'), 'Musik'), { cleared: 'Musik' });
  has(clearsOf(s)[0], { mission: 'mail-f', via: 'revolut', amount: 99 });
  has(s.get(), { left: 0 });
  assert.equal(s.get().done['mail-f'].kind, 'pay');
  // Wallet's name didn't fit, but Revolut's does when they are one
  const t = server({ mails: [failedMail()] });
  t.context.refresh();
  assert.equal(wallet(t, 'MSK DIGITAL 4411', '98 kr', at('08:50')).cleared, undefined);
  has(revolut(t, 'Paid 98,00 kr. at Musik', at('08:51')), { merged: true, cleared: 'Musik' });
  assert.equal(clearsOf(t).length, 1);
  // A Wallet purchase that cleared it already doesn't clear again when Revolut comes
  const u = server({ mails: [failedMail()] });
  u.context.refresh();
  assert.equal(wallet(u, 'MUSIK.COM', '99 kr', at('08:50')).cleared, 'Musik');
  has(revolut(u, 'Paid 99,00 kr. at Musik', at('08:52')), { merged: true });
  assert.equal(clearsOf(u).length, 1);
  has(clearsOf(u)[0], { via: 'purchase' });
});

test('"You spent" is a purchase too, with the store in the title or in the line', () => {
  const s = server();
  has(revolut(s, '🛍️ You spent 18,40 €\nEUR balance: 96,30 €', at('08:10')), { ok: true, store: 'Musikbox', amount: 137, original: 18.4, currency: 'EUR', isNew: true });
  has(buysOf(s)[0], { kind: 'buy', amount: 137, name: 'Musikbox', via: 'revolut', original: 18.4, currency: 'EUR', rate: 7.4612 });
  has(revolut(s, '🛍️ You spent 18,40 €\nEUR balance: 96,30 €', at('08:10')), { isNew: false }, 'sent twice');
  for (const [body, store, amount, original] of [
    ['You spent 45,50 kr.', 'Musikbox', 45.5],
    ['You spent kr 1.045,50\nDKK balance: 200 kr.', 'Musikbox', 1045.5],
    ['🛍️ You spent DKK 12 at Kiosk\nDKK balance: 188 kr.', 'Kiosk', 12],
    ['You spent €4.20 at Café Exemple', 'Café Exemple', 31, 4.2],
    ['You spent 4,30 € at Café Exemple EUR balance: 92,00 €', 'Café Exemple', 32, 4.3],
    ['You’ve spent 4,40 € EUR balance: 87,60 €', 'Musikbox', 33, 4.4],
    ['You spent 1.234,50 €\\nEUR balance: 10,00 €', 'Musikbox', 9211, 1234.5],
    ['You spent 2\u00a0000 kr.', 'Musikbox', 2000],
    ['You spent 22,-', 'Musikbox', 22],
  ]) has(revolut(s, body, at('08:20')), { store, amount, isNew: true, original }, body);
  assert.doesNotMatch(JSON.stringify([...s.props]), /spent|balance:/i);
});

test('"You spent" and Wallet are one purchase, it can wait for a rate, and it clears a payment mission', () => {
  for (const isWalletFirst of [true, false]) {
    const s = server();
    const both = [() => wallet(s, 'MUSIKBOX EU', '18,40 €', at('08:50')), () => revolut(s, 'You spent 18,40 €', at('08:52'))];
    if (!isWalletFirst) both.reverse();
    has(both[0](), { isNew: true });
    has(both[1](), { merged: true, isNew: false });
    assert.equal(buysOf(s).length, 1);
    has(buysOf(s)[0], { name: 'Musikbox', via: 'both', amount: 137 });
  }
  const s = server();
  has(revolut(s, 'You spent THB 500', at('08:10'), 'Market Example'), { needsRate: true });
  s.rates.THB = 0.19;
  has(buysOf(s)[0], { amount: 95 });
  const m = server({ mails: [failedMail()] });
  m.context.refresh();
  has(revolut(m, 'You spent 99 kr.\nDKK balance: 10 kr.', at('08:55'), 'Musik'), { cleared: 'Musik' });
  has(m.get(), { left: 0 });
});

test('what isn’t a payment never counts, whatever it says', () => {
  const s = server();
  const bodies = ['You received 500 kr. from Alex\nDKK balance: 800 kr.', 'You topped up 200 kr.', 'Top-up of 20 € was successful', 'You exchanged 100 kr. to 13,40 €',
    'You sent 200 kr. to Alex', 'Transfer of 30 € to Robin', 'Your 18,40 € payment at Musikbox was declined', 'Payment of 18,40 € at Musikbox declined. Not enough money',
    'You spent 900 kr. this week', 'You spent 900 kr. on groceries', 'You spent 900 kr.\n20% less than last month', 'You were paid 5.000 kr. at 09:00', 'You’ve been paid 5.000 kr. at work',
    'You spent 18,40 €\nDeclined: not enough money', 'Refund of 18,40 € from Musikbox', 'Paid 200 kr. to Alex', 'You spent a lot', 'Payment updated'];
  for (const body of bodies) assert.deepEqual(revolut(s, body, at('08:30'), 'Musikbox'), { ok: true, ignored: true }, body);
  for (const title of ['Payment declined', 'Your weekly summary', 'Refund']) assert.deepEqual(revolut(s, 'You spent 18,40 €', at('08:30'), title), { ok: true, ignored: true }, title);
  assert.deepEqual(buysOf(s), []);
  // A store can be called almost anything
  has(revolut(s, 'You spent 18,40 €', at('08:31'), 'Weekday'), { store: 'Weekday' });
  has(revolut(s, 'You spent 18,50 € at New Balance', at('08:31'), 'New Balance'), { store: 'New Balance' });
});

test('checkSetup counts the ignored notifications with an amount, without their text', () => {
  const s = server();
  revolut(s, 'You blew 18,40 € on Musikbox', at('08:10')); // a new wording
  revolut(s, 'Something about ₺120', at('08:12'));
  revolut(s, 'Your card was frozen\nEUR balance: 96,30 €', at('08:14'));
  revolut(s, 'Get Premium', at('08:16'));
  revolut(s, 'You spent 5 kr.', at('08:18'));
  s.context.checkSetup();
  assert.match(s.logged(), /Revolut: 1 payment this week, 4 notifications ignored \(2 with an amount\), last at 08:18\. The balance is from 08:14/);
  assert.doesNotMatch(s.logged(), /Musikbox|blew|18[.,]4|120|96[.,]3/);
});

test('the latest balance of each currency is kept', () => {
  const s = server();
  s.context.save_('bank', { balance: 345.67, at: `${TODAY}T06:00:00.000Z`, ignored: [] }); // from the version before
  has(s.get().money.revolut[0], { currency: 'DKK', balance: 345.67 });
  revolut(s, 'You spent 18,40 €\nEUR balance: 96,30 €', at('08:10'));
  revolut(s, 'You received £5\nGBP balance: £20', at('08:20'));
  assert.deepEqual(s.get().money.revolut.map((b) => [b.currency, b.balance, b.kr]), [['DKK', 345.67, 345.67], ['EUR', 96.3, 719], ['GBP', 20, 171]]);
  revolut(s, 'You spent 1 €\nEUR balance: 500 €', at('08:05'));
  assert.equal(s.get().money.revolut[1].balance, 96.3, 'an older one');
  revolut(s, 'You exchanged 96,30 € DKK balance: 1.000,50 kr. EUR balance: 0,00 €', at('08:30'));
  assert.deepEqual(s.get().money.revolut.map((b) => [b.currency, b.balance, b.kr]), [['DKK', 1000.5, 1000.5], ['EUR', 0, 0], ['GBP', 20, 171]]);
  revolut(s, 'Hello\nEUR balance: -4 €', at('08:40'));
  assert.equal(s.get().money.revolut[1].balance, 0, 'below 0 is left out');
  // Without a rate there is no amount in kroner
  revolut(s, 'You received 10 PLN\nPLN balance: 10', at('08:40'));
  assert.deepEqual(s.get().money.revolut[3], { currency: 'PLN', balance: 10, at: `${TODAY}T07:40:00.000Z` });
});

const bus = (s, body, time) => revolut(s, body, time, 'City Bus');

test('"Payment updated" changes the earlier purchase, and only once', () => {
  const s = server();
  bus(s, '🚌 You spent 2 €\nEUR balance: 98,00 €', at('08:10'));
  const [first] = buysOf(s);
  has(bus(s, '🚌 Payment updated from 2 € to 5,20 €\nEUR balance: 94,80 €', at('08:40')), { ok: true, store: 'City Bus', amount: 39, original: 5.2, currency: 'EUR', isNew: false, updated: true });
  const [buy, ...more] = buysOf(s);
  assert.equal(more.length, 0);
  has(buy, { id: first.id, at: first.at, amount: 39, original: 5.2, rate: 7.4612 });
  assert.deepEqual(buy.updates, [{ at: `${TODAY}T07:40:00.000Z`, from: 2, to: 5.2, more: 24 }]);
  assert.equal(s.get().money.revolut[0].balance, 94.8);
  // The same ones again
  has(bus(s, '🚌 Payment updated from 2 € to 5,20 €\nEUR balance: 94,80 €', at('08:41')), { isNew: false, amount: 39 });
  has(bus(s, '🚌 You spent 2 €\nEUR balance: 98,00 €', at('08:10')), { isNew: false });
  assert.deepEqual(buysOf(s), [buy]);
  // Lower, and then to nothing: the money comes back
  has(bus(s, 'Payment updated from €5.20 to €4', at('08:45')), { amount: 30 });
  has(bus(s, 'Payment updated from 4 € to 0 €', at('08:50')), { amount: 0 });
  assert.deepEqual(buysOf(s).map((m) => [m.amount, m.updates.map((u) => u.more)]), [[0, [24, -9, -30]]]);
  // In kroner, and another trip that day
  bus(s, 'You spent 10 kr.', at('08:20'));
  has(bus(s, 'Payment updated from 10 kr. to 24,50 kr. DKK balance: 100 kr.', at('08:52')), { amount: 24.5 });
  assert.equal(buysOf(s).length, 2);
});

test('an update without its purchase is a purchase of the new amount', () => {
  const s = server();
  has(bus(s, 'Payment updated from 2 € to 5,20 €', at('08:40')), { store: 'City Bus', amount: 39, isNew: true });
  has(bus(s, 'Payment updated from 2 € to 5,20 €', at('08:44')), { isNew: false }, 'sent twice, 4 minutes apart');
  assert.equal(buysOf(s).length, 1);
  // Another store, another amount, or more than 3 days ago
  revolut(s, 'You spent 3 €', at('08:10'), 'Kiosk');
  bus(s, 'You spent 4 €', at('08:12'));
  has(bus(s, 'Payment updated from 3 € to 6 €', at('08:50')), { isNew: true });
  s.later(4 * 86400000);
  has(bus(s, 'Payment updated from 4 € to 7 €', new Date(NOW + 4 * 86400000).toISOString()), { isNew: true });
  assert.equal(buysOf(s).length, 5);
  assert.deepEqual(bus(s, 'Payment updated from 9 € to 0 €', at('08:55')), { ok: true, ignored: true }, 'nothing to add');
});

test('within 3 days, and one I undid stays undone', () => {
  const s = server();
  bus(s, 'You spent 2 €', at('08:10'));
  const [buy] = buysOf(s);
  s.get({ key: KEY, money: JSON.stringify([{ id: buy.id, undone: true }]) });
  s.later(2.9 * 86400000);
  has(bus(s, 'Payment updated from 2 € to 5,20 €', new Date(NOW + 2.9 * 86400000).toISOString()), { isNew: false });
  assert.deepEqual(buysOf(s).map((m) => [m.undone, m.original]), [[true, 5.2]]);
});

test('an updated purchase that Wallet also saw is one, in every order', () => {
  const told = {
    spent: (s) => bus(s, 'You spent 2 €', at('08:10')),
    first: (s) => wallet(s, 'CITY BUS EU', '2,00 €', at('08:11')),
    updated: (s) => bus(s, 'Payment updated from 2 € to 5,20 €', at('08:40')),
    second: (s) => wallet(s, 'CITY BUS EU', '5,20 €', at('08:41')),
  };
  for (const order of ['spent first updated', 'first spent updated', 'spent updated first', 'first updated', 'first updated spent', 'spent updated second', 'spent second updated',
    'updated second', 'second updated', 'spent first updated second', 'spent first second updated']) {
    const s = server();
    for (const name of order.split(' ')) { told[name](s); told[name](s); }
    const counted = buysOf(s).filter((m) => !m.undone);
    assert.deepEqual(counted.map((m) => [m.name, m.original, m.amount]), [['City Bus', 5.2, 39]], order);
  }
});

test('an update can clear a payment mission, and changes what the purchase cleared or paid for a heist', () => {
  const s = server({ mails: [failedMail()] });
  s.context.refresh();
  revolut(s, 'You spent 10 kr.', at('08:10'), 'Musik');
  has(s.get(), { left: 1 });
  has(revolut(s, 'Payment updated from 10 kr. to 99 kr.', at('08:40'), 'Musik'), { cleared: 'Musik' });
  has(s.get(), { left: 0 });
  revolut(s, 'Payment updated from 99 kr. to 98 kr.', at('08:45'), 'Musik');
  assert.deepEqual(clearsOf(s).map((m) => [m.amount, m.charge]), [[98, undefined]]);
  const h = server();
  plan(h);
  revolut(h, 'You spent 3.000 kr.', at('08:10'), 'Hotel Bellavista');
  revolut(h, 'Payment updated from 3.000 kr. to 3.100 kr.', at('08:40'), 'Hotel Bellavista');
  assert.deepEqual([money(h, 'prep')[0].amount, clearsOf(h)[0].amount, buysOf(h)[0].amount], [3100, 3100, 3100]);
});

/* ---------- "Fix your ... payment" ---------- */

test('paid before the script read that my card was declined: the mission clears at the scan', () => {
  const mails = [];
  const s = server({ mails });
  s.context.refresh();
  revolut(s, 'You spent 99 kr.', at('08:20'), 'Musik'); // before the email, so this didn't fix it
  mails.push(failedMail({ day: TODAY, at: '08:05' })); // 09:05 in Copenhagen
  s.later(20 * 60000);
  revolut(s, 'You spent 99 kr.', at('09:15'), 'Musik');
  has(s.get(), { left: 0 });
  s.context.refresh();
  has(s.get(), { left: 0 });
  assert.deepEqual(clearsOf(s).map((m) => [m.mission, m.at, m.via, m.charge]), [['mail-f', `${TODAY}T08:15:00.000Z`, 'revolut', undefined]]);
  assert.equal(s.get().done['mail-f'].kind, 'pay');
  // One from before the email doesn't
  const late = server({ mails: [failedMail({ day: TODAY, at: '07:55' })] });
  revolut(late, 'You spent 99 kr.', at('08:20'), 'Musik');
  late.context.refresh();
  assert.equal(late.get().missions.length, 1);
  assert.equal(clearsOf(late).length, 0);
});

test('a purchase that was not clear stays that way when one of the two missions is finished', () => {
  const shop = failedMail({ from: 'Musik Shop <no-reply@musikshop.example>', id: 'g', thread: 'two' });
  const mails = [failedMail(), shop];
  const s = server({ mails });
  s.context.refresh();
  assert.equal(revolut(s, 'You spent 99 kr.', at('08:55'), 'Musik').cleared, undefined);
  s.get({ key: KEY, done: `mail-f.150.${Math.floor(NOW / 1000)}` });
  s.later(3600000);
  // A third one from just before that purchase, for another amount
  mails.push(failedMail({ from: 'Musik Club <no-reply@musikclub.example>', id: 'h', thread: 'three', day: TODAY, at: '07:50', body: 'We could not charge 149 kr.' }));
  s.context.refresh();
  assert.equal(clearsOf(s).length, 0);
  has(s.get(), { left: 2 });
});

test('a receipt from Stripe or another address settles it too, with the same store and amount', () => {
  const receipt = (more) => ({ id: 'p', thread: 'two', day: TODAY, at: '09:30', from: 'Musik <receipts@stripe.example>', subject: 'Your receipt from Musik', body: 'Amount paid: 99 kr.', ...more });
  const run = (more, isBought) => {
    const mails = [failedMail()];
    const s = server({ mails });
    s.context.refresh();
    s.later(2 * 3600000);
    if (isBought) revolut(s, 'You spent 99 kr.', at('10:20'), 'Musik');
    mails.push(receipt(more));
    s.context.refresh();
    s.context.refresh();
    return s;
  };
  const s = run();
  assert.deepEqual(clearsOf(s).map((m) => [m.mission, m.amount, m.charge]), [['mail-f', 99, true]]);
  has(s.get(), { left: 0 });
  assert.equal(clearsOf(run({ body: 'Amount paid: 149 kr.' })).length, 0, 'another amount');
  assert.equal(clearsOf(run({ from: 'Netto <receipts@stripe.example>', subject: 'Your receipt from Netto' })).length, 0, 'another store');
  // With the purchase too, it still comes off once
  const both = run({}, true);
  assert.deepEqual([clearsOf(both).map((m) => m.charge), buysOf(both).length], [[undefined], 1]);
});

test('a monthly payment that failed and was paid 6 days later counts once', () => {
  const s = server({ mails: [failedMail({ day: '2026-12-14', at: '07:00' })] });
  s.get(withCosts([{ id: 'music001', name: 'Musik', amount: 99, day: 14 }]));
  s.context.refresh();
  s.later(6 * 86400000);
  s.context.refresh();
  has(revolut(s, 'You spent 99 kr.', new Date(NOW + 6 * 86400000).toISOString(), 'Musik'), { cleared: 'Musik' });
  assert.equal(buysOf(s)[0].bill, 'fix-music001-2026-12');
  // Without a mission, 6 days is still too far
  const t = server();
  t.get(withCosts([{ id: 'music001', name: 'Musik', amount: 99, day: 14 }]));
  t.later(6 * 86400000);
  revolut(t, 'You spent 99 kr.', new Date(NOW + 6 * 86400000).toISOString(), 'Musik');
  assert.equal(buysOf(t)[0].bill, undefined);
});

/* ---------- Messages: WhatsApp and other apps ---------- */

// TODAY is a Monday, and it's 09:00 in Copenhagen.
const ARRIVED = `${TODAY}T09:00:00+01:00`;
const chat = (s, verdict, from = 'Robin', time = ARRIVED, app = 'WhatsApp') => s.post({ from, verdict, time, ...(app && { app }) });
const chatItems = (s) => s.context.load_('chat', { items: [] }).items;
const everything = (s) => { const got = s.get(); return got.missions.concat(got.upcoming); };

test('reads when, in English, French and Danish, from the day the message came', () => {
  const { context } = server();
  const when = (words, isPlan = false, title = '') => plain(context.chatWhen_(words, TODAY, isPlan, title));
  const cases = [
    // [words, plans?, title, date, time]
    ['tomorrow at 8', true, 'Dinner', '2026-12-15', '20:00'],
    ['tmrw 7', true, '', '2026-12-15', '19:00'],
    ['tonight 7', false, 'Call mum', TODAY, '19:00'],
    ['at 8', false, 'Drop off the keys', TODAY, '08:00'],
    ['Friday', false, '', '2026-12-18', null],
    ['monday', false, '', '2026-12-21', null],
    ['this weekend', true, '', '2026-12-19', null],
    ['20:00', false, '', TODAY, '20:00'],
    ['08:00', true, '', TODAY, '08:00'],
    ['7pm', false, '', TODAY, '19:00'],
    ['Sunday at 11', true, 'Brunch', '2026-12-20', '11:00'],
    ['20 Dec at 7', true, 'Drinks', '2026-12-20', '19:00'],
    ['in 2 days', false, '', '2026-12-16', null],
    ['fredag kl 20', true, '', '2026-12-18', '20:00'],
    ['i morgen kl. 8', true, 'Middag', '2026-12-15', '20:00'],
    ['i morgen tidlig kl 7', true, 'Løbetur', '2026-12-15', '07:00'],
    ['i aften', true, '', TODAY, null],
    ['lørdag', false, '', '2026-12-19', null],
    ['om 3 dage', false, '', '2026-12-17', null],
    ['demain soir 20h', true, '', '2026-12-15', '20:00'],
    ['samedi à 8h', true, 'Dîner', '2026-12-19', '20:00'],
    ['mardi 14h30', false, '', '2026-12-15', '14:30'],
    ['ce soir vers 9', false, '', TODAY, '21:00'],
    ['le 24 décembre', true, '', '2026-12-24', null],
    ['après-demain', false, '', '2026-12-16', null],
    ['aujourd’hui', false, '', TODAY, null],
  ];
  for (const [words, isPlan, title, date, time] of cases) assert.deepEqual(when(words, isPlan, title), { date, time }, words);
  assert.deepEqual(when('after the match'), { date: TODAY, time: null, words: 'after the match' });
  for (const words of ['', '-', 'none', '?', 'anytime']) assert.deepEqual(when(words), { date: null, time: null }, JSON.stringify(words));
});

test('a plan from a message is an invite, and only "in" makes it a mission', () => {
  const s = server();
  has(chat(s, 'MISSION | plans | Friday at 7 | Café Noir | Dinner with Robin'), { ok: true, mission: 'Dinner with Robin', isNew: true, invite: true });
  const got = s.get();
  assert.deepEqual([got.missions.length, got.upcoming.length], [0, 0], 'not a mission yet');
  assert.equal(got.invites.length, 1);
  const [invite] = got.invites;
  has(invite, {
    title: 'Dinner with Robin', from: 'Robin', app: 'WhatsApp', via: 'WhatsApp · Robin', date: '2026-12-18', time: '19:00',
    place: 'Café Noir', address: 'Café Noir', status: 'new', askAt: null, cost: null, amount: null,
  });
  assert.ok(invite.id.startsWith('chat-'));
  // I'm in: a plan like any other, greyed out until its day, with the same id
  const answer = s.get({ key: KEY, invite: `${invite.id}.in.${Math.floor(NOW / 1000)}` });
  assert.deepEqual(answer.invites, []);
  has(answer.upcoming[0], { id: invite.id, title: 'Dinner with Robin', category: 'plans', dueDate: '2026-12-18', time: '19:00', via: 'WhatsApp · Robin', source: 'chat' });
  s.later(4 * 86400000);
  const [mission] = s.get().missions;
  has(mission, { id: invite.id, overdue: false });
  // Finishing it is a plan for my character: +6 Respect in the app
  const done = s.get({ key: KEY, done: `${mission.id}.0.${Math.floor((NOW + 4 * 86400000) / 1000)}.plans` });
  has(done, { left: 0 });
  assert.equal(done.done[mission.id].kind, 'plans');
});

test('errands, payments and replies from messages stay missions', () => {
  const s = server();
  chat(s, 'MISSION | errand | today | | Bring the ladder back');
  chat(s, 'MISSION | payment | today | | Pay Alex back 120 kr');
  chat(s, 'MISSION | reply | | | ', 'Kim');
  const got = s.get();
  assert.deepEqual(got.invites, []);
  assert.deepEqual(got.missions.map((m) => m.title).sort(), ['Bring the ladder back', 'Pay Alex back 120 kr', 'Reply to Kim']);
  assert.ok(chatItems(s).every((item) => item.kind !== 'invite'));
});

test('maybe comes back the next day at 10:00, pass is gone for good', () => {
  const s = server();
  chat(s, 'MISSION | plans | Saturday | | Board games', 'Alex');
  chat(s, 'MISSION | plans | Saturday | | Sauna', 'Kim');
  const [games, sauna] = s.get().invites;
  const answer = s.get({ key: KEY, invite: `${games.id}.maybe.${Math.floor(NOW / 1000)},${sauna.id}.pass` });
  assert.deepEqual(answer.invites.map((i) => [i.title, i.status, i.askAt]), [['Board games', 'maybe', '2026-12-15T09:00:00.000Z']]);
  // Monday 08:00 UTC is 09:00 in Copenhagen, so Tuesday 10:00 there is 09:00 UTC.
  assert.deepEqual(answer.missions.concat(answer.upcoming), []);
  // Another message about the sauna doesn't bring it back
  has(chat(s, 'MISSION | plans | Saturday at 6 | | sauna!', 'Kim'), { isNew: false, invite: true });
  assert.deepEqual(s.get().invites.map((i) => i.title), ['Board games']);
  // Undo: "new" takes a decision back
  assert.deepEqual(s.get({ key: KEY, invite: `${sauna.id}.new` }).invites.map((i) => [i.title, i.status]), [['Board games', 'maybe'], ['Sauna', 'new']]);
  // Only what the script knows, and only these four words
  s.get({ key: KEY, invite: 'chat-unknown1.in,mail-abc.in,' + `${games.id}.yes,${games.id}.in.x` });
  assert.ok(![...s.props.keys()].some((k) => /unknown|mail-abc/.test(k)));
  assert.equal(s.props.get(`invite:${games.id}`).split(' ')[0], 'maybe');
});

test('an invite I never decided on expires after its day, or 7 days after it came', () => {
  const s = server();
  chat(s, 'MISSION | plans | tomorrow at 8 | | Drinks', 'Alex');
  chat(s, 'MISSION | plans | | | Climbing some time', 'Kim');
  assert.equal(s.get().invites.length, 2);
  s.later(86400000);
  assert.equal(s.get().invites.length, 2, 'on its day it still counts');
  s.later(86400000);
  assert.deepEqual(s.get().invites.map((i) => i.title), ['Climbing some time']);
  s.later(5 * 86400000);
  const got = s.get();
  assert.deepEqual(got.invites, [], 'the one without a day, a week later');
  assert.deepEqual([got.missions.length, got.stars], [0, 0], 'nothing is lost');
  // A maybe expires too, and the script forgets what I said about it once the invite is gone
  const t = server();
  chat(t, 'MISSION | plans | tomorrow | | Brunch', 'Robin');
  const [brunch] = t.get().invites;
  t.get({ key: KEY, invite: `${brunch.id}.maybe` });
  t.later(2 * 86400000);
  assert.deepEqual(t.get().invites, []);
  t.later(10 * 86400000);
  chat(t, 'MISSION | errand | | | Buy milk', 'Robin', '2026-12-26T09:00:00+01:00');
  t.context.refresh();
  assert.ok(![...t.props.keys()].some((k) => k.startsWith('invite:')));
});

test('two messages about the same plan are one invite', () => {
  const s = server();
  has(chat(s, 'MISSION | plans | Friday | | Dinner', 'Robin'), { isNew: true });
  s.later(3 * 3600000);
  has(chat(s, 'MISSION | plans | Friday at 7 | Café Noir | dinner at Café Noir', 'robin', `${TODAY}T12:00:00+01:00`), { isNew: false, invite: true });
  const [invite] = s.get().invites;
  has(invite, { title: 'Dinner', time: '19:00', place: 'Café Noir', date: '2026-12-18' }, 'and the second one fills in the time and place');
  // Another sender, another day or another plan is another invite
  has(chat(s, 'MISSION | plans | Friday | | Dinner', 'Alex', `${TODAY}T12:00:00+01:00`), { isNew: true });
  has(chat(s, 'MISSION | plans | Saturday | | Dinner', 'Robin', `${TODAY}T12:00:00+01:00`), { isNew: true });
  has(chat(s, 'MISSION | plans | Friday | | Drinks', 'Robin', `${TODAY}T12:00:00+01:00`), { isNew: true });
  assert.equal(s.get().invites.length, 4);
});

test('an invite keeps what it costs, if the line says, and never the message', () => {
  const s = server();
  s.post({ from: 'Kim', verdict: 'MISSION | plans | Friday at 8 | Musikbox | Concert 250 kr', time: ARRIVED, app: 'Instagram', text: 'The whole message' });
  const [item] = chatItems(s);
  assert.deepEqual(Object.keys(item).sort(), ['address', 'amount', 'app', 'at', 'category', 'cost', 'date', 'from', 'id', 'kind', 'place', 'received', 'source', 'time', 'tip', 'title', 'via']);
  has(s.get().invites[0], { cost: '250 kr', amount: 250, app: 'Instagram' });
  assert.doesNotMatch(JSON.stringify([...s.props]), /whole message/);
});

test('checkSetup counts the invites, without their titles', () => {
  const s = server();
  s.context.checkSetup();
  assert.match(s.logged(), /Invites: none yet/);
  chat(s, 'MISSION | plans | Friday | | Dinner', 'Robin');
  chat(s, 'MISSION | plans | Saturday | | Board games', 'Alex', `${TODAY}T08:30:00+01:00`);
  chat(s, 'MISSION | plans | Sunday | | Brunch', 'Kim', `${TODAY}T08:45:00+01:00`);
  const [dinner, games] = s.get().invites;
  s.get({ key: KEY, invite: `${dinner.id}.in,${games.id}.maybe` });
  s.context.checkSetup();
  assert.match(s.logged(), /Invites: 1 new, 1 maybe, 1 in, the newest at 09:00\n/);
  assert.doesNotMatch(s.logged(), /Robin|Alex|Kim|Dinner|Brunch|games/);
});

test('"at mine" is the sender’s home, which is never looked up', () => {
  for (const where of ['mine', 'at mine', 'my place', 'chez moi', 'hos mig', 'Mine']) {
    const s = server();
    chat(s, `MISSION | plans | tonight at 8 | ${where} | Dinner`, 'Alex');
    const [invite] = s.get().invites;
    has(invite, { title: 'Dinner at Alex’s', place: 'Alex’s place', address: null, lat: null, time: '20:00' });
  }
});

test('where it is: an address, a known place, a district, somebody’s home', () => {
  const s = server();
  const place = (where) => {
    chat(s, `MISSION | errand | today | ${where} | Errand ${where}`);
    return everything(s).find((m) => m.title === `Errand ${where}`);
  };
  has(place('Eksempelvej 1, 2200 København N'), { address: 'Eksempelvej 1, 2200 København N' });
  has(place('Nørreport'), { lat: 55.68336, address: 'Nørre Voldgade 13, 1358 København K' });
  has(place('Nørrebro'), { place: 'Nørrebro', address: null });
  has(place('Alex’s'), { place: 'Alex’s', address: null });
  has(place('hos Alex'), { place: 'hos Alex', address: null });
  has(place('-'), { place: null, address: null });
});

test('a reply, an errand and words nobody can read', () => {
  const s = server();
  chat(s, 'MISSION | reply | | | ', 'Book club', ARRIVED, null); // from an older shortcut, without the app
  chat(s, 'MISSION | errand | after the match | | Bring the ladder back');
  chat(s, 'MISSION | errand | | | Buy milk');
  const missions = s.get().missions;
  has(missions.find((m) => m.title === 'Reply to Book club'), { dueDate: TODAY, chapter: 'anytime', via: 'Message · Book club' });
  has(missions.find((m) => m.title === 'Bring the ladder back'), { dueDate: TODAY, time: null, chapter: 'anytime', tip: 'When: “after the match”' });
  has(missions.find((m) => m.title === 'Buy milk'), { dueDate: null, category: 'groceries' });
  // Tomorrow the reply and the errand for today are over. Neither is overdue.
  s.later(86400000);
  assert.deepEqual(s.get().missions.map((m) => m.title), ['Buy milk']);
});

test('the same message within an hour is one mission, and 30 a day at most', () => {
  const s = server();
  const verdict = 'MISSION | errand | Friday at 7 | | Buy wine';
  has(chat(s, verdict), { isNew: true });
  s.later(40 * 60000);
  has(chat(s, verdict.replace('wine', 'Wine'), 'Robin', `${TODAY}T09:40:00+01:00`), { isNew: false });
  has(chat(s, verdict, 'Alex'), { isNew: true }, 'another sender');
  has(chat(s, verdict.replace('Friday', 'Saturday')), { isNew: true }, 'another day');
  s.later(50 * 60000);
  has(chat(s, verdict, 'Robin', `${TODAY}T10:30:00+01:00`), { isNew: true }, 'an hour and a half later');
  assert.equal(chatItems(s).length, 4);
  for (let i = 0; chatItems(s).length < 30; i++) chat(s, `MISSION | errand | | | Errand ${i}`);
  has(chat(s, 'MISSION | errand | | | One too many'), { ok: false, error: 'refused', reason: 'Too many missions from messages today' });
  has(chat(s, 'MISSION | errand | | | Still today', 'Robin', '2026-12-15T09:00:00+01:00'), { ok: false }, 'a time ahead is now');
  s.later(86400000);
  has(chat(s, 'MISSION | errand | | | Tomorrow is fine', 'Robin', '2026-12-15T10:30:00+01:00'), { ok: true, isNew: true });
});

test('NONE is answered and forgotten, and junk is refused', () => {
  const s = server();
  for (const verdict of ['NONE', 'none', ' None | just chatting']) assert.deepEqual(chat(s, verdict), { ok: true, mission: null }, verdict);
  assert.equal(s.props.has('chat'), false, 'nothing was saved');
  const refused = [
    [{ from: 'Robin', verdict: 'Secret: see you at 8', time: ARRIVED }, /start with MISSION or NONE/],
    [{ from: 'Robin', verdict: 'MISSIONARY | plans | | | Secret', time: ARRIVED }, /start with MISSION or NONE/],
    [{ from: 'Robin', verdict: 'MISSION | secret | | | Secret', time: ARRIVED }, /type must be/],
    [{ from: 'Robin', verdict: 'MISSION | plans | Friday | | ', time: ARRIVED }, /no title/],
    [{ from: '', verdict: 'MISSION | plans | | | Secret', time: ARRIVED }, /no sender/],
    [{ from: { name: 'Robin' }, verdict: 'MISSION | plans | | | Secret', time: ARRIVED }, /no sender/],
    [{ from: 'Robin', verdict: ['MISSION | plans | | | Secret'] }, /no verdict/],
    [{ from: 'Robin', verdict: `MISSION | plans | | | ${'Secret '.repeat(50)}` }, /too long/],
    [{ from: 'Robin', verdict: 'NONE', extra: 'Secret'.repeat(200) }, /too big/],
  ];
  for (const [body, reason] of refused) {
    const answer = s.post(body);
    assert.equal(answer.error, 'refused', JSON.stringify(body).slice(0, 80));
    has(answer, { ok: false, error: 'refused' });
    assert.match(answer.reason, reason, JSON.stringify(body).slice(0, 80));
  }
  assert.equal(s.props.has('chat'), false);
  assert.doesNotMatch(s.logged(), /Secret|Robin/);
  has(s.post({ from: 'Robin', verdict: 'MISSION | plans | | | Dinner' }, { key: 'wrong' }), { ok: false, error: 'unauthorized' });
  assert.equal(s.props.has('chat'), false);
});

test('keeps only what makes the mission, never the message', () => {
  const s = server();
  s.post({ from: 'Robin', verdict: 'MISSION | payment | tomorrow | Musik | Pay Musik 99 kr', time: ARRIVED, text: 'The whole message' });
  const [item] = chatItems(s);
  assert.deepEqual(Object.keys(item).sort(), ['address', 'at', 'category', 'cost', 'date', 'from', 'id', 'kind', 'place', 'received', 'source', 'store', 'time', 'tip', 'title', 'via']);
  assert.doesNotMatch(JSON.stringify([...s.props]), /whole message/);
});

test('a WhatsApp payment clears by itself with a purchase, like one from an email', () => {
  const s = server();
  chat(s, 'MISSION | payment | tomorrow | Musik | Pay Musik 99 kr');
  const [mission] = everything(s);
  has(mission, { category: 'bill', payment: true, cost: '99 kr', dueDate: '2026-12-15' });
  assert.equal(s.post({ store: 'Netto', amount: '99 kr' }).cleared, undefined);
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '99 kr' }).cleared, 'Musik');
  assert.equal(s.get().done[mission.id].kind, 'pay');
  // Overdue and unpaid, it raises the wanted level like any bill.
  const t = server();
  chat(t, 'MISSION | payment | tomorrow | | Pay Alex back');
  t.later(2 * 86400000);
  has(t.get(), { stars: 1 });
});

test('checkSetup tells how many came this week, and when the last one did', () => {
  const s = server();
  s.context.checkSetup();
  assert.match(s.logged(), /Messages: no missions yet/);
  chat(s, 'MISSION | plans | Friday | | Dinner', 'Robin', '2026-12-13T21:15:00+01:00'); // Sunday: last week
  chat(s, 'MISSION | errand | | | Buy milk');
  chat(s, 'MISSION | reply | | | ', 'Alex');
  s.later(3600000);
  s.context.checkSetup();
  assert.match(s.logged(), /Messages: 2 missions this week, last at 09:00\n/);
  assert.doesNotMatch(s.logged(), /Robin|Alex|milk/);
});

test('a message from any app says the app on the card, and "Message" without one', () => {
  const s = server();
  chat(s, 'MISSION | errand | | | Water the plants', 'Robin', ARRIVED, 'Instagram');
  chat(s, 'MISSION | errand | | | Return the drill', 'Alex', ARRIVED, null);
  chat(s, 'MISSION | errand | | | Buy stamps', 'Kim', ARRIVED, `Messages${' and more'.repeat(10)}`);
  s.post({ from: 'Sam', verdict: 'MISSION | errand | | | Feed the cat', time: ARRIVED, app: { name: 'Messenger' } });
  const via = Object.fromEntries(s.get().missions.map((m) => [m.title, m.via]));
  assert.deepEqual(via, {
    'Water the plants': 'Instagram · Robin', 'Return the drill': 'Message · Alex', 'Buy stamps': `Messages${' and more'.repeat(10)}`.slice(0, 30).trim() + ' · Kim', 'Feed the cat': 'Message · Sam',
  });
});

/* ---------- The daily boss ---------- */

// Made-up missions, as buildMissions_ makes them
const mission = (id, more = {}) => ({
  id, aliases: [], title: id, category: 'home', chapter: 'anytime', time: null, overdue: false, cold: false, payment: false,
  dueDate: null, amount: null, since: null, source: 'reminder', ...more,
});
const pick = (missions, { done = new Map(), yesterday = null } = {}) => JSON.parse(JSON.stringify(server().context.pickBoss_(missions, done, TODAY, yesterday)));

test('the boss: overdue money first, then a deadline, then what I avoided longest', () => {
  const money = mission('bill', { category: 'bill', payment: true, overdue: true, dueDate: '2026-12-12', chapter: 'heat' });
  const older = mission('debt', { category: 'debt', payment: true, overdue: true, dueDate: '2026-12-09', chapter: 'heat' });
  const deadline = mission('parcel', { category: 'parcel', dueDate: '2026-12-15', source: 'email' });
  const today = mission('return', { category: 'clothes', dueDate: TODAY, source: 'email' });
  const avoided = mission('kitchen', { overdue: true, dueDate: '2026-12-06', chapter: 'heat' });
  const waiting = mission('reply', { category: 'other', since: '2026-12-11', source: 'email' });
  assert.deepEqual(pick([avoided, deadline, money, older, waiting]), { id: 'debt', ids: ['debt'], rule: 'overdue', days: 5 });
  assert.deepEqual(pick([avoided, deadline, today, waiting]), { id: 'return', ids: ['return'], rule: 'deadline', days: 0 });
  assert.deepEqual(pick([avoided, deadline, waiting]), { id: 'parcel', ids: ['parcel'], rule: 'deadline', days: 1 });
  assert.deepEqual(pick([waiting, avoided]), { id: 'kitchen', ids: ['kitchen'], rule: 'avoided', days: 8 });
  assert.deepEqual(pick([waiting]), { id: 'reply', ids: ['reply'], rule: 'avoided', days: 3 });
  // Overdue but not money is only avoided; money that isn't overdue yet is a deadline
  assert.equal(pick([avoided, mission('rent', { category: 'bill', payment: true, dueDate: '2026-12-15', amount: 9000 })]).rule, 'deadline');
});

test('a tie goes to the bigger amount, then to the heat', () => {
  const a = mission('a', { category: 'bill', payment: true, overdue: true, dueDate: '2026-12-12', amount: 120 });
  const b = mission('b', { category: 'bill', payment: true, overdue: true, dueDate: '2026-12-12', amount: 742 });
  assert.equal(pick([a, b]).id, 'b');
  const cold = mission('c', { since: '2026-12-10' });
  const hot = mission('d', { since: '2026-12-10', chapter: 'heat' });
  assert.equal(pick([cold, hot]).id, 'd');
  assert.equal(pick([cold, { ...hot, amount: 0 }, { ...cold, id: 'e', amount: 50 }]).id, 'e', 'the amount comes before the heat');
});

test('never plans, meals, the gym, "Clock in", appointments, cold cases, or what is done', () => {
  const long = { overdue: true, dueDate: '2026-12-01', since: '2026-12-01' };
  const never = [
    mission('plans', { ...long, category: 'plans' }), mission('meal', { ...long, category: 'meal' }), mission('gym', { ...long, category: 'gym' }),
    mission('work-2026-12-14', { category: 'work', shift: { from: '09:00', to: '17:00' }, since: '2026-12-01' }),
    mission('dentist', { category: 'dentist', time: '14:00', dueDate: TODAY, since: '2026-12-01', source: 'email' }),
    mission('event', { category: 'other', dueDate: '2026-12-15', source: 'calendar' }),
    mission('done', { ...long, aliases: ['done-too'] }),
    mission('cold', { ...long, cold: true, chapter: 'cold' }),
  ];
  assert.equal(pick(never, { done: new Map([['done-too', { at: NOW }]]) }), null);
});

test('not yesterday’s boss: the next one gets its turn', () => {
  const kitchen = mission('kitchen', { since: '2026-12-01', aliases: ['kitchen-2'] });
  const laundry = mission('laundry', { since: '2026-12-10' });
  assert.equal(pick([kitchen, laundry]).id, 'kitchen');
  assert.equal(pick([kitchen, laundry], { yesterday: { id: 'kitchen-2', ids: ['kitchen-2', 'kitchen'] } }).id, 'laundry');
  assert.equal(pick([kitchen], { yesterday: { id: 'kitchen', ids: ['kitchen', 'kitchen-2'] } }), null);
});

const BILLS = [{ title: 'Pay the electricity bill', due: '2026-12-10' }, { title: 'Pay back Kim', due: '2026-12-12' }];

test('picked at 07:00, once, the same on every sync, even when it goes away', () => {
  const s = server({ now: Date.parse(`${TODAY}T05:30:00Z`) }); // 06:30 in Copenhagen
  s.post({ reminders: BILLS });
  assert.equal(s.get().boss, null, 'not before 07:00');
  s.later(3600000);
  const boss = s.get().boss;
  has(boss, { date: TODAY, rule: 'overdue', days: 4, status: 'picked' });
  assert.equal(s.get().missions.find((m) => m.id === boss.id).title, 'Pay the electricity bill');
  // A newer, older bill, and the boss gone from the list: still the same boss today
  s.post({ reminders: [{ title: 'Pay the old debt', due: '2026-11-01' }, BILLS[1]] });
  s.context.refresh();
  has(s.get().boss, { id: boss.id, status: 'picked' });
  assert.ok(!s.get().missions.some((m) => m.id === boss.id));
});

test('a quiet day has no boss', () => {
  const s = server();
  s.post({ reminders: [{ title: 'Buy milk', due: TODAY + 'T18:00' }] });
  assert.deepEqual(s.get().boss, { date: TODAY, id: null });
  assert.equal(s.get().log.days[TODAY]?.boss, undefined);
});

test('beaten before 22:00: one star less today, and the log says so', () => {
  const s = server();
  s.post({ reminders: BILLS });
  const { boss, stars } = s.get();
  assert.equal(stars, 2);
  s.get({ key: KEY, done: `${boss.id}.150.${seconds(TODAY, '13:40')}.paylate` });
  const after = s.get();
  has(after.boss, { status: 'beaten', kind: 'paylate' });
  assert.equal(after.stars, 0, 'its own star, and one more');
  has(after.log.days[TODAY], { boss: 'beaten', bossKind: 'paylate', paylate: 1 });
  assert.match(s.post({ events: [] }).text, /^1 mission today$/);
  // The next day the pardon is over, and the day stays beaten
  s.later(86400000);
  const next = s.get();
  assert.equal(next.stars, 1);
  assert.equal(next.log.days[TODAY].boss, 'beaten');
  assert.notEqual(next.boss.id, boss.id);
});

test('not beaten by 22:00: nothing lost, and it is missed', () => {
  const s = server();
  s.post({ reminders: BILLS });
  const { boss } = s.get();
  s.later(13 * 3600000 + 30 * 60000); // 22:30 in Copenhagen
  s.get({ key: KEY, done: `${boss.id}.150.${seconds(TODAY, '21:30')}.paylate` }); // 22:30 in Copenhagen
  const late = s.get();
  has(late.boss, { status: 'missed' });
  assert.equal(late.stars, 1, 'only its own star is gone');
  has(late.log.days[TODAY], { boss: 'missed', paylate: 1 });
});

test('a payment that clears by itself beats the boss', () => {
  const s = server({ mails: [failedMail()] });
  s.context.refresh();
  has(s.get().boss, { id: 'mail-f', rule: 'avoided', status: 'picked' });
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '99 kr' }).cleared, 'Musik');
  has(s.get().boss, { id: 'mail-f', status: 'beaten', kind: 'pay' });
});

test('the script and the app have the same boss hours', async () => {
  const { BOSS } = await import('../js/config.js');
  const { context } = server();
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([BOSS_FROM, BOSS_UNTIL])', context)), [BOSS.from, BOSS.until]);
});

/* ---------- Heists ---------- */

// Every heist here is made up.
const HEIST = {
  id: 'rome0001', name: 'The Rome Job', target: 10000, deadline: '2027-04-10', cut: 2500, autoCut: true, created: `${TODAY}T07:00:00.000Z`,
  steps: [
    { id: 'hotel001', title: 'Book Hotel Bellavista', estimate: 3000 },
    { id: 'camera01', title: 'Buy a camera at Fotohuset', due: '2027-01-20', estimate: 800, pocket: true },
    { id: 'route001', title: 'Plan the route' },
  ],
};
const HOTEL = 'heist-rome0001-hotel001';
const CAMERA = 'heist-rome0001-camera01';
const plan = (s, change = {}) => s.get({ key: KEY, heist: JSON.stringify({ ...HEIST, ...change }) });
const until = (s, day) => s.later(Date.parse(`${day}T08:00:00Z`) - s.context.Date.now());
const money = (s, kind) => s.get().money.entries.filter((e) => e.kind === kind && !e.undone);
const send = (s, ...changes) => s.get({ key: KEY, money: JSON.stringify(changes) });
const putIn = (amount, more) => ({ id: `money-x${Math.round(Math.abs(amount))}`, at: `${TODAY}T08:00:00.000Z`, kind: 'extra', amount, heist: 'rome0001', ...more });
async function appHeist() { return import('../js/heist.js'); }

test('keeps a heist, one active and the rest queued', () => {
  const s = server();
  assert.deepEqual(s.get().heists, []);
  const [heist] = plan(s).heists;
  has(heist, { id: 'rome0001', name: 'The Rome Job', target: 10000, deadline: '2027-04-10', cut: 2500, autoCut: true, autoSince: TODAY, started: TODAY });
  assert.equal(heist.steps.length, 3);
  s.later(1000);
  plan(s, { id: 'lisbon01', name: 'The Lisbon Job', created: `${TODAY}T07:30:00.000Z` });
  assert.deepEqual(s.get().heists.map((h) => [h.id, h.started]), [['rome0001', TODAY], ['lisbon01', undefined]]);
  assert.ok(s.get().missions.every((m) => m.heist !== 'The Lisbon Job'), 'a queued one has no missions yet');
  // The next one starts when the first is gone
  s.get({ key: KEY, heist: JSON.stringify({ id: 'rome0001', gone: true }) });
  assert.deepEqual(s.get().heists.map((h) => [h.id, h.started]), [['lisbon01', TODAY]]);
});

test('an edit keeps what the script knows, and nonsense changes nothing', () => {
  const s = server();
  const before = plan(s).heists;
  for (const bad of [{ target: 0 }, { target: '10000' }, { deadline: '2027-02-31x' }, { name: ' ' }, { id: 'KEY' }, { id: '../x' }]) assert.deepEqual(plan(s, bad).heists, before, JSON.stringify(bad));
  for (const text of ['x', 'null', '[]', '5', JSON.stringify({ ...HEIST, id: undefined })]) assert.deepEqual(s.get({ key: KEY, heist: text }).heists, before);
  assert.equal(plan(s, { id: 'toolate1', deadline: TODAY }).heists.length, 1);
  s.later(5 * 86400000);
  const [edited] = plan(s, { name: 'The Roman Job', started: '2020-01-01', over: { kind: 'complete' }, created: '2020-01-01' }).heists;
  has(edited, { name: 'The Roman Job', started: TODAY, autoSince: TODAY, created: HEIST.created });
  assert.equal(edited.over, undefined);
  for (let i = 0; i < 9; i++) plan(s, { id: `many000${i}` });
  assert.equal(s.get().heists.length, 6);
  assert.doesNotMatch(s.logged(), /Roman|10000/);
});

test('the automatic cut: once per payday, in the take and off what I can spend', async () => {
  const [{ takeOf }, { overview }] = await Promise.all([appHeist(), import('../js/money.js')]);
  const s = server();
  plan(s);
  assert.equal(money(s, 'cut').length, 0);
  until(s, '2026-12-23');
  s.context.refresh();
  s.context.refresh();
  assert.deepEqual(money(s, 'cut'), [{ id: 'cut-rome0001-2026-12-23', at: '2026-12-22T23:00:00.000Z', kind: 'cut', amount: 2500, heist: 'rome0001' }]);
  // The salary that I enter later counts from the start of payday, so the cut comes off it
  send(s, { id: 'money-sal', at: '2026-12-23T09:00:00.000Z', kind: 'salary', amount: 20000, from: '2026-12-23' });
  const { entries, paydays } = s.get().money;
  assert.equal(overview({ entries, costs: [], paydays }, '2026-12-23').spendable, 17500);
  assert.equal(takeOf(entries, 'rome0001'), 2500);
  // An undone one doesn't come back, and two at once when nothing ran for a while
  send(s, { id: 'cut-rome0001-2026-12-23', undone: true });
  until(s, '2027-02-26');
  assert.deepEqual(money(s, 'cut').map((e) => e.id), ['cut-rome0001-2027-01-25', 'cut-rome0001-2027-02-25']);
});

test('no automatic cut before it was on, or without it', () => {
  const s = server();
  plan(s, { autoCut: false });
  until(s, '2026-12-28');
  assert.equal(money(s, 'cut').length, 0);
  plan(s);
  assert.equal(money(s, 'cut').length, 0, 'the payday before I turned it on stays mine to fund');
  send(s, { id: 'cut-rome0001-2026-12-23', at: '2026-12-28T09:00:00.000Z', kind: 'cut', amount: 1000, heist: 'rome0001' });
  until(s, '2027-01-25');
  assert.deepEqual(money(s, 'cut').map((e) => e.amount), [1000, 2500]);
  // The app can't change one that is there
  send(s, { id: 'cut-rome0001-2027-01-25', at: '2027-01-25T09:00:00.000Z', kind: 'cut', amount: 5, heist: 'rome0001' });
  assert.equal(money(s, 'cut').at(-1).amount, 2500);
});

test('takes what I add and what I correct, also below 0, and refuses the rest', () => {
  const s = server();
  plan(s);
  send(s, putIn(500, { name: 'Sold a lamp' }), putIn(-120.5, { kind: 'correction' }));
  assert.deepEqual(s.get().money.entries.map((e) => [e.kind, e.amount, e.name]), [['extra', 500, 'Sold a lamp'], ['correction', -120.5, undefined]]);
  const before = s.get().money.entries;
  for (const bad of [putIn(-5), putIn(6, { heist: '../x' }), putIn(7, { heist: undefined }), putIn(8, { id: 'prep-heist-a-b', kind: 'prep', mission: 'heist-c-d' }), putIn(9, { id: 'cut-x', kind: 'extra' })]) {
    assert.deepEqual(send(s, bad).money.entries, before, JSON.stringify(bad));
  }
});

test('the take stays, however long ago it was put in', () => {
  const s = server();
  plan(s);
  send(s, putIn(500));
  s.post({ store: 'Netto', amount: '86 kr' });
  until(s, '2027-03-30');
  s.context.refresh();
  assert.equal(money(s, 'buy').length, 0, 'an old purchase is forgotten');
  assert.equal(money(s, 'extra').length, 1);
});

test('prep steps are missions like the others', () => {
  const s = server();
  plan(s);
  const { missions, upcoming } = s.get();
  const hotel = missions.find((m) => m.id === HOTEL);
  has(hotel, { title: 'Book Hotel Bellavista', heist: 'The Rome Job', payment: true, cost: '≈ 3.000 kr', overdue: false });
  assert.equal(missions.find((m) => m.title === 'Plan the route').payment, false);
  assert.ok(![...missions, ...upcoming].some((m) => m.id === CAMERA), 'not weeks before its day');
  until(s, '2027-01-14');
  assert.ok(s.get().upcoming.some((m) => m.id === CAMERA));
  until(s, '2027-01-18');
  assert.ok(s.get().missions.some((m) => m.id === CAMERA));
  until(s, '2027-01-22');
  const late = s.get();
  has(late.missions.find((m) => m.id === CAMERA), { overdue: true });
  assert.equal(late.stars, 1);
  assert.equal(late.boss.id, CAMERA, 'and it can be the daily boss');
  // Finished in the app
  s.get({ key: KEY, done: `${CAMERA}.150.${Math.floor(s.context.Date.now() / 1000)}.paylate` });
  assert.equal(s.get().done[CAMERA].kind, 'paylate');
  assert.equal(s.get().boss.status, 'beaten');
});

test('a purchase finishes the step of its store, and counts once', async () => {
  const [{ takeOf }, { overview }] = await Promise.all([appHeist(), import('../js/money.js')]);
  const s = server();
  plan(s);
  send(s, { id: 'money-set', at: `${TODAY}T07:00:00.000Z`, kind: 'set', amount: 9000 });
  assert.equal(s.post({ store: 'Hotel Miramar', amount: '3000 kr' }).cleared, undefined, 'not every hotel');
  assert.equal(s.post({ store: 'Bellavista', amount: '9000 kr' }).cleared, undefined, 'nor every amount');
  assert.equal(s.post({ store: 'Route', amount: '50 kr' }).cleared, undefined, 'nor a step without an estimate');
  const undo = s.get().money.entries.filter((e) => e.kind === 'buy').map((e) => ({ id: e.id, undone: true }));
  send(s, ...undo);
  s.post({ store: 'HOTEL BELLAVISTA', amount: '3.120 kr' });
  const { entries, paydays } = s.get().money;
  has(entries.find((e) => e.kind === 'prep'), { id: `prep-${HOTEL}`, amount: 3120, heist: 'rome0001', mission: HOTEL });
  assert.equal(takeOf(entries, 'rome0001'), 3120);
  assert.equal(overview({ entries, costs: [], paydays }, TODAY).spendable, 5880, 'off once');
  assert.equal(s.get().done[HOTEL].kind, 'pay');
  // The guess of a tap in the app doesn't replace what I paid
  send(s, { id: `prep-${HOTEL}`, at: `${TODAY}T08:00:00.000Z`, kind: 'prep', amount: 3000, heist: 'rome0001', mission: HOTEL });
  assert.equal(money(s, 'prep')[0].amount, 3120);
});

test('paid from the savings pocket: not in the take, and not off what I can spend', async () => {
  const [{ takeOf }, { overview }] = await Promise.all([appHeist(), import('../js/money.js')]);
  const s = server();
  plan(s);
  until(s, '2027-01-19');
  send(s, { id: 'money-set', at: '2027-01-19T07:00:00.000Z', kind: 'set', amount: 5000 });
  const before = takeOf(s.get().money.entries, 'rome0001');
  s.post({ store: 'Fotohuset', amount: '850 kr' });
  const { entries, paydays } = s.get().money;
  has(entries.find((e) => e.kind === 'prep'), { mission: CAMERA, amount: 850, pocket: true, back: true });
  assert.equal(takeOf(entries, 'rome0001'), before);
  assert.equal(overview({ entries, costs: [], paydays }, '2027-01-19').spendable, 5000);
});

test('a receipt in my email finishes a step too, and its purchase comes off once', async () => {
  const [{ takeOf }, { overview }] = await Promise.all([appHeist(), import('../js/money.js')]);
  for (const order of ['receipt', 'purchase']) {
    const mails = [];
    const s = server({ mails });
    plan(s);
    send(s, { id: 'money-set', at: `${TODAY}T07:00:00.000Z`, kind: 'set', amount: 9000 });
    s.context.refresh();
    if (order === 'purchase') s.post({ store: 'Hotel Bellavista', amount: '3.000 kr' });
    s.later(2 * 3600000);
    mails.push({ id: 'r', from: 'Hotel Bellavista <hej@bellavista.example>', subject: 'Betaling modtaget', body: 'Tak for din betaling. Beløb: 3.000 kr.', day: TODAY, at: '09:30' });
    s.context.refresh();
    s.context.refresh();
    if (order === 'receipt') s.post({ store: 'Hotel Bellavista', amount: '3.000 kr', time: `${TODAY}T11:00` });
    const { entries, paydays } = s.get().money;
    assert.equal(takeOf(entries, 'rome0001'), 3000, order);
    assert.equal(overview({ entries, costs: [], paydays }, TODAY).spendable, 6000, order);
    assert.ok(s.get().done[HOTEL], order);
  }
});

test('a step I opened again is not finished by the same payment', () => {
  const s = server();
  plan(s);
  s.post({ store: 'Hotel Bellavista', amount: '3.000 kr' });
  s.get({ key: KEY, undone: HOTEL, money: JSON.stringify([{ id: `clear-${HOTEL}`, undone: true }, { id: `prep-${HOTEL}`, undone: true }]) });
  assert.equal(s.post({ store: 'Hotel Bellavista', amount: '3.000 kr', time: `${TODAY}T08:40` }).cleared, undefined);
  assert.equal(money(s, 'prep').length, 0);
  // By hand it can be done again
  send(s, { id: `prep-${HOTEL}`, at: `${TODAY}T08:00:00.000Z`, kind: 'prep', amount: 3000, name: 'Book Hotel Bellavista', heist: 'rome0001', mission: HOTEL });
  assert.equal(money(s, 'prep').length, 1);
});

test('complete on the deadline, and the next one starts', () => {
  const s = server();
  plan(s, { deadline: '2027-02-10' });
  plan(s, { id: 'lisbon01', name: 'The Lisbon Job', created: `${TODAY}T07:30:00.000Z`, deadline: '2027-09-01', autoCut: false });
  send(s, putIn(6000));
  s.get({ key: KEY, done: `${HOTEL}.150.${Math.floor(NOW / 1000)}.pay` });
  until(s, '2027-02-09');
  assert.equal(s.get().heists[0].over, undefined, 'the target is in, but the day is not there');
  until(s, '2027-02-10');
  const { heists, missions } = s.get();
  assert.deepEqual(heists[0].over, { kind: 'complete', day: '2027-02-10', take: 11000, steps: 1, of: 3, onTime: 2, cuts: 2 });
  assert.equal(heists[1].started, '2027-02-10');
  assert.ok(missions.every((m) => m.heist !== 'The Rome Job'), 'its steps go with it');
  assert.deepEqual(plan(s, { name: 'Changed' }).heists[0], heists[0], 'the archive stays as it was');
  until(s, '2027-02-26');
  assert.equal(money(s, 'cut').length, 2, 'no cuts after it');
});

test('complete when a trip over the deadline begins', () => {
  const s = server();
  plan(s, { deadline: '2026-12-22', cut: 0 });
  s.post({ events: [{ title: 'In Rome', start: '2026-12-18', end: '2026-12-23T23:59', allDay: 'Yes' }] });
  send(s, putIn(10000));
  until(s, '2026-12-17');
  assert.equal(s.get().heists[0].over, undefined);
  until(s, '2026-12-18');
  has(s.get().heists[0].over, { kind: 'complete', day: '2026-12-18', take: 10000, cuts: 0 });
  // Not by a trip that ends before it
  const other = server();
  plan(other, { deadline: '2026-12-22', cut: 0 });
  other.post({ events: [{ title: 'In Rome', start: '2026-12-15', end: '2026-12-17T23:59', allDay: 'Yes' }] });
  send(other, putIn(10000));
  until(other, '2026-12-16');
  assert.equal(other.get().heists[0].over, undefined);
});

test('over the day after a deadline without the target, and nothing is lost', () => {
  const s = server();
  plan(s, { deadline: '2026-12-20' });
  send(s, putIn(4000));
  until(s, '2026-12-20');
  assert.equal(s.get().heists[0].over, undefined, 'the whole last day counts');
  until(s, '2026-12-21');
  has(s.get().heists[0].over, { kind: 'over', take: 4000 });
  assert.equal(s.get().stars, 0);
  assert.equal(money(s, 'extra').length, 1);
});

test('checkSetup counts heists without names or amounts', () => {
  const s = server();
  plan(s);
  s.context.checkSetup();
  assert.match(s.logged(), /Heists.*1 active, 0 cuts so far, 117 days left, 0 waiting, 0 over/);
  assert.doesNotMatch(s.logged(), /Rome Job|Bellavista|10000/);
});

test('the script and the app have the same limits, and the same take and paydays of a heist', async () => {
  const { HEIST: limits } = await import('../js/config.js');
  const { paydaysBetween, takeOf } = await appHeist();
  const { context } = server();
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify([MAX_HEISTS, MAX_STEPS])', context)), [limits.most, limits.steps]);
  for (const [from, deadline] of [['2026-12-14', '2027-04-10'], ['2026-12-23', '2027-01-25'], ['2026-11-30', '2028-02-29'], ['2026-12-24', '2026-12-25']]) {
    assert.deepEqual(plain(context.heistPaydays_({ deadline }, from, deadline)), paydaysBetween(from, deadline), `${from} ${deadline}`);
  }
  const entries = [putIn(500), putIn(-20.25, { kind: 'correction' }), putIn(900, { kind: 'prep', pocket: true }), putIn(70, { undone: true }), putIn(5, { heist: 'other' })];
  context.entries = entries;
  assert.equal(vm.runInContext("takeOf_(entries, 'rome0001')", context), 479.75);
  assert.equal(takeOf(entries, 'rome0001'), 479.75);
});

/* ---------- Other currencies ---------- */

// The rates are made up, like the stores: a euro is 7.4612 kr, a dollar 6.41, a pound 8.53 and a krona 0.66 in server()
const buyOf = (answer) => ({ amount: answer.amount, original: answer.original, currency: answer.currency });

test('a purchase in euros, dollars or pounds comes off in whole kroner, with the original kept', () => {
  const s = server();
  has(wallet(s, 'Boulangerie Exemple', '€12.50', at('08:10')), { ok: true, store: 'Boulangerie Exemple', amount: 93, original: 12.5, currency: 'EUR', isNew: true });
  has(revolut(s, '⚒ Paid 12,50 € at Marché Exemple', at('08:20')), { amount: 93, original: 12.5, currency: 'EUR' });
  has(revolut(s, 'Paid €4,20 at Café Exemple\nEUR Balance: €10.00', at('08:30')), { amount: 31, original: 4.2, currency: 'EUR' });
  assert.deepEqual(buyOf(wallet(s, 'Diner Example', '$8.40', at('08:40'))), { amount: 54, original: 8.4, currency: 'USD' });
  assert.deepEqual(buyOf(wallet(s, 'Diner Example', 'US$ 1,250.00', at('08:41'))), { amount: 8013, original: 1250, currency: 'USD' });
  assert.deepEqual(buyOf(revolut(s, 'Paid £3.20 at Corner Shop', at('08:50'))), { amount: 27, original: 3.2, currency: 'GBP' });
  assert.deepEqual(buyOf(wallet(s, 'Kiosk Exempel', '100 SEK', at('09:00'))), { amount: 66, original: 100, currency: 'SEK' });
  has(buysOf(s)[0], { amount: 93, name: 'Boulangerie Exemple', original: 12.5, currency: 'EUR', rate: 7.4612 });
  assert.deepEqual(s.get().money.revolut, [{ currency: 'EUR', balance: 10, at: `${TODAY}T07:30:00.000Z`, kr: 75 }]);
  assert.doesNotMatch(s.logged(), /Exemple|Example|12[.,]5/);
});

test('kroner purchases are as before, and never ask for a rate', () => {
  const s = server();
  assert.deepEqual(wallet(s, 'Netto', '86,50 kr.', at('08:10')), { ok: true, store: 'Netto', amount: 86.5, isNew: true });
  assert.deepEqual(revolut(s, 'Paid 12 kr. at Kiosk\nDKK Balance: 300 kr.', at('08:20')), { ok: true, store: 'Kiosk', amount: 12, isNew: true });
  assert.deepEqual(Object.keys(buysOf(s)[0]).sort(), ['amount', 'at', 'id', 'kind', 'name']);
  assert.deepEqual(s.fetched, []);
});

test('a rate is asked once a day for each currency, and kept', () => {
  const s = server();
  wallet(s, 'Boulangerie Exemple', '€12.50', at('08:10'));
  wallet(s, 'Marché Exemple', '€3', at('08:20'));
  wallet(s, 'Diner Example', '$5', at('08:30'));
  s.get();
  assert.deepEqual(s.fetched.map((url) => new URL(url).searchParams.get('from')), ['EUR', 'USD']);
  assert.equal(s.props.get('rate:EUR'), `${TODAY} 7.4612`);
  s.later(86400000);
  s.rates.EUR = 7.4588;
  assert.equal(wallet(s, 'Marché Exemple', '€10', `${TODAY.slice(0, 8)}15T08:00:00+01:00`).amount, 75);
  assert.equal(s.fetched.length, 3, 'the next day, once more');
  assert.equal(s.props.get('rate:EUR'), '2026-12-15 7.4588');
});

test('without an answer: the last rate, then 7.46 for a euro', () => {
  const s = server();
  s.props.set('rate:EUR', '2026-12-10 7.4501').set('rate:USD', '2026-12-10 6.5');
  s.ratesDown = true;
  has(wallet(s, 'Boulangerie Exemple', '€100', at('08:10')), { amount: 745, rate: undefined });
  has(buysOf(s)[0], { amount: 745, rate: 7.4501 });
  assert.equal(wallet(s, 'Diner Example', '$10', at('08:20')).amount, 65);
  assert.equal(s.props.get('rate:EUR'), '2026-12-10 7.4501', 'an old rate stays old');
  const fresh = server();
  fresh.ratesDown = true;
  has(wallet(fresh, 'Boulangerie Exemple', '€12.50', at('08:10')), { amount: 93, original: 12.5, currency: 'EUR' });
  has(buysOf(fresh)[0], { rate: 7.46 });
  assert.match(fresh.logged(), /No exchange rate for EUR/);
  assert.doesNotMatch(fresh.logged(), /Exemple|12[.,]5/);
});

test('another currency without any rate is kept, and gets one at the next sync', () => {
  const s = server({ rates: { EUR: 7.4612 } });
  const answer = wallet(s, 'Market Example', 'THB 500', at('08:10'));
  assert.deepEqual(answer, { ok: true, store: 'Market Example', amount: 0, original: 500, currency: 'THB', needsRate: true, isNew: true });
  has(buysOf(s)[0], { amount: 0, original: 500, currency: 'THB', needsRate: true });
  assert.deepEqual(wallet(s, 'Market Example', 'THB 500', at('08:10')).isNew, false, 'a retry is the same one');
  s.get();
  assert.equal(buysOf(s)[0].needsRate, true, 'still no rate');
  s.rates.THB = 0.19;
  const [settled] = buysOf(s);
  assert.equal(settled.amount, 95);
  assert.equal(settled.rate, 0.19);
  assert.equal(settled.needsRate, undefined);
  assert.equal(buysOf(s).length, 1);
  s.context.checkSetup();
  assert.match(s.logged(), /1 in another currency\. Rates: EUR 7\.46 today, THB 0\.19 today/);
});

test('Wallet and Revolut about one purchase in euros count once', () => {
  // Both in euros, in either order
  for (const first of ['wallet', 'revolut']) {
    const s = server();
    const fromWallet = () => wallet(s, 'Boulangerie Exemple Paris', '12,50 €', at('08:50'));
    const fromRevolut = () => revolut(s, '⚒ Paid €12.50 at Boulangerie Exemple', at('08:52'), 'Boulangerie Exemple');
    if (first === 'wallet') { fromWallet(); has(fromRevolut(), { merged: true, amount: 93, currency: 'EUR' }); } else { fromRevolut(); has(fromWallet(), { merged: true }); }
    assert.equal(buysOf(s).length, 1, first);
    has(buysOf(s)[0], { amount: 93, name: 'Boulangerie Exemple', via: 'both' });
  }
  // Wallet with the kroner the bank took, Revolut in euros: within 3%
  const s = server();
  wallet(s, 'Boulangerie Exemple', '94,10 kr.', at('08:50'));
  has(revolut(s, 'Paid €12.50 at Boulangerie Exemple', at('08:51')), { merged: true });
  assert.equal(buysOf(s).length, 1);
  // Another amount in euros is another purchase, also when the kroner are close
  const t = server();
  wallet(t, 'Boulangerie Exemple', '€12.50', at('08:50'));
  has(revolut(t, 'Paid €12.80 at Boulangerie Exemple', at('08:51')), { isNew: true });
  assert.equal(buysOf(t).length, 2);
  // And kroner that are more than 3% off too
  const u = server();
  wallet(u, 'Boulangerie Exemple', '97 kr.', at('08:50'));
  has(revolut(u, 'Paid €12.50 at Boulangerie Exemple', at('08:51')), { isNew: true });
});

test('a payment in euros clears its mission, and a receipt in euros comes off once in kroner', () => {
  const s = server({ mails: [failedMail()] }); // 99 kr
  s.context.refresh();
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '€14.00' }).cleared, undefined, '104 kr is too far');
  assert.equal(s.post({ store: 'MUSIK.COM', amount: '€13.40' }).cleared, 'Musik', '100 kr is within 3%');
  has(clearsOf(s)[0], { amount: 100, original: 13.4, currency: 'EUR', via: 'purchase' });
  const mails = [failedMail({ body: 'We could not charge €13.30.' })];
  const r = server({ mails });
  r.context.refresh();
  r.later(2 * 3600000);
  mails.push({ ...MUSIK, id: 'p', thread: 'two', day: TODAY, at: '09:30', subject: 'Payment received', body: 'Amount: €13.30' });
  r.context.refresh();
  has(clearsOf(r)[0], { amount: 99, original: 13.3, currency: 'EUR', via: 'receipt', charge: true });
  assert.equal(r.post({ store: 'MUSIK.COM', amount: '€13.30' }).cleared, undefined, 'the same payment');
  assert.equal(clearsOf(r)[0].charge, undefined);
});

test('a heist step paid in dollars matches on the kroner', () => {
  const s = server();
  plan(s);
  has(s.post({ store: 'HOTEL BELLAVISTA', amount: 'USD 470' }), { amount: 3013, currency: 'USD' });
  has(money(s, 'prep')[0], { mission: HOTEL, amount: 3013 });
  assert.equal(s.get().done[HOTEL].kind, 'pay');
});

/* ---------- A failed payment under more than one name ---------- */

// Company, Stripe and the bank each call it something else. All made up.
const lydbog = (more) => ({ id: 'f', thread: 'one', day: TODAY, at: '07:00', from: 'Lydbog <no-reply@lydbog.example>',
  subject: 'Payment failed', body: 'We could not charge 99 kr.', ...more });
const viaStripe = (more) => lydbog({ id: 'g', thread: 'two', at: '07:30', from: 'Lydbog Ireland Limited <failed@stripe.example>', ...more });
const titles = (s) => s.get().missions.map((m) => m.title);
const failedRun = (...mails) => {
  const all = [];
  const s = server({ mails: all });
  s.context.refresh(); // receipts count from now on
  all.push(...mails);
  s.later(10 * 60000);
  s.context.refresh();
  return Object.assign(s, { mails: all, mail(more) { all.push(more); s.later(10 * 60000); s.context.refresh(); } });
};
const lydbogReceipt = (more) => ({ id: 'r', thread: 'receipt', day: TODAY, at: '09:00', from: 'Lydbog <no-reply@lydbog.example>', subject: 'Betaling modtaget', body: 'Beløb: 99 kr.', ...more });

test('two emails about one failed payment are one mission, with the shortest name', () => {
  assert.deepEqual(titles(failedRun(viaStripe({ at: '06:30' }), lydbog())), ['Fix your Lydbog payment']);
  assert.deepEqual(titles(failedRun(lydbog(), viaStripe())), ['Fix your Lydbog payment']);
  for (const name of ['Lydbog ApS', 'Lydbog A/S', 'Lydbog GmbH', 'Lydbog Europe', 'Lydbog Inc', 'Lydbog Ltd']) {
    assert.equal(titles(failedRun(lydbog(), viaStripe({ from: `${name} <failed@stripe.example>` }))).length, 1, name);
  }
  assert.equal(titles(failedRun(lydbog(), viaStripe({ body: 'We could not charge your card.' }))).length, 1, 'one without an amount');
  assert.equal(titles(failedRun(lydbog(), viaStripe({ body: 'We could not charge 149 kr.' }))).length, 2, 'another amount');
  assert.equal(titles(failedRun(lydbog({ day: '2026-12-12' }), viaStripe())).length, 2, 'more than 24 hours apart');
  assert.equal(titles(failedRun(lydbog(), viaStripe({ from: 'Filmklub Ireland <failed@stripe.example>' }))).length, 2, 'another company');
});

test('the one mission is paid once, whatever comes first', () => {
  const stripeReceipt = lydbogReceipt({ from: 'Lydbog Ireland Limited <receipts@stripe.example>', subject: 'Your receipt from Lydbog Ireland Limited', body: 'Amount paid: 99 kr.' });
  for (const receipt of [lydbogReceipt(), stripeReceipt]) {
    const s = failedRun(lydbog(), viaStripe());
    assert.equal(revolut(s, 'You spent 99 kr.', at('08:50'), 'LYDBOGPAY').cleared, 'Lydbog');
    has(s.get(), { left: 0 });
    s.mail(receipt);
    s.context.refresh();
    has(s.get(), { left: 0 });
    assert.deepEqual(clearsOf(s).map((m) => [m.via, m.charge]), [['revolut', undefined]]);
  }
  // Without a purchase, the receipt takes it off, once
  const t = failedRun(lydbog(), viaStripe());
  t.mail(lydbogReceipt());
  t.mail(stripeReceipt && { ...stripeReceipt, id: 'r2', thread: 'receipt2' });
  has(t.get(), { left: 0 });
  assert.equal(clearsOf(t).filter((m) => m.charge).length, 1);
});

test('a purchase under a completely different name pays it, when the amount and currency are exactly the same', () => {
  const s = failedRun(lydbog());
  for (const paid of ['You spent 100 kr.', 'You spent 98,50 kr.', 'You spent 99 €']) {
    assert.equal(revolut(s, paid, at('08:50'), 'Boghandel').cleared, undefined, paid);
  }
  assert.equal(revolut(s, 'You spent 99 kr.', at('08:55'), 'Boghandel').cleared, 'Lydbog');
  has(s.get(), { left: 0 });
  assert.deepEqual(clearsOf(s).map((m) => [m.mission, m.name, m.amount]), [['mail-f', 'Lydbog', 99]]);

  const euro = failedRun(lydbog({ body: 'We could not charge €9.99.' }));
  assert.equal(revolut(euro, 'You spent 75 kr.', at('08:50'), 'Boghandel').cleared, undefined, 'the same in kroner is not the same');
  assert.equal(revolut(euro, 'You spent 9,99 €', at('08:55'), 'Boghandel').cleared, 'Lydbog');

  const late = failedRun(lydbog({ day: '2026-12-11' })); // more than 3 days ago
  assert.equal(revolut(late, 'You spent 99 kr.', at('08:55'), 'Boghandel').cleared, undefined);

  // A mission with the store's name goes by the old rules, so nothing else is guessed
  const named = failedRun(lydbog(), lydbog({ id: 'h', thread: 'three', from: 'Filmklub <no-reply@filmklub.example>', body: 'We could not charge 49 kr.' }));
  assert.equal(revolut(named, 'You spent 49 kr.', at('08:55'), 'Lydbog').cleared, undefined);
  assert.equal(clearsOf(named).length, 0);
});

test('under a different name, also when the purchase or the receipt comes before the scan', () => {
  // Paid before the script read the email
  const all = [];
  const s = server({ mails: all });
  s.context.refresh();
  revolut(s, 'You spent 99 kr.', at('08:50'), 'Boghandel');
  all.push(lydbog());
  s.later(20 * 60000);
  s.context.refresh();
  has(s.get(), { left: 0 });
  assert.equal(clearsOf(s).length, 1);

  // The receipt is read first, then the purchase arrives
  const t = failedRun(lydbog());
  t.mail(lydbogReceipt());
  assert.equal(clearsOf(t)[0].charge, true);
  revolut(t, 'You spent 99 kr.', at('08:55'), 'Boghandel');
  assert.deepEqual([clearsOf(t).map((m) => m.charge), buysOf(t).length], [[undefined], 1]);

  // The failed email, the purchase and the receipt are all read in one scan
  const both = [];
  const u = server({ mails: both });
  u.context.refresh();
  revolut(u, 'You spent 99 kr.', at('08:50'), 'Boghandel');
  both.push(lydbog(), lydbogReceipt());
  u.later(20 * 60000);
  u.context.refresh();
  u.context.refresh();
  assert.deepEqual(clearsOf(u).map((m) => [m.via, m.charge]), [['receipt', undefined]]);
});

test('different names and more than one that fits: it asks, and Yes clears that one', () => {
  const film = () => lydbog({ id: 'h', thread: 'three', from: 'Filmklub <no-reply@filmklub.example>' });
  const s = failedRun(lydbog(), film());
  assert.equal(revolut(s, 'You spent 99 kr.', at('08:55'), 'Boghandel').cleared, undefined);
  const [ask] = s.get().money.asks;
  assert.deepEqual(ask.bills.map((b) => [b.id, b.name]).sort(), [['mail-f', 'Lydbog'], ['mail-h', 'Filmklub']]);
  const buy = buysOf(s)[0];
  assert.equal(ask.id, buy.id);
  const got = answerBill(s, { id: buy.id, kind: 'buy', at: buy.at, amount: buy.amount, bill: 'mail-h' });
  assert.deepEqual([got.asks, s.get().left], [[], 1]);
  assert.deepEqual(clearsOf(s).map((m) => [m.mission, m.name, m.charge]), [['mail-h', 'Filmklub', undefined]]);
  assert.equal(buysOf(s)[0].bill, undefined, 'it can still be a monthly payment');
  // Sent again, it doesn't clear the other one too
  answerBill(s, { id: buy.id, kind: 'buy', at: buy.at, amount: buy.amount, bill: 'mail-f' });
  assert.equal(clearsOf(s).length, 1);

  const no = failedRun(lydbog(), film());
  revolut(no, 'You spent 99 kr.', at('08:55'), 'Boghandel');
  const bought = buysOf(no)[0];
  const after = answerBill(no, { id: bought.id, kind: 'buy', at: bought.at, amount: bought.amount, bill: 'no' });
  assert.deepEqual([after.asks, no.get().left], [[], 2]);
});
