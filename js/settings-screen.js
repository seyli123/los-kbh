// The screen where I connect my Apps Script, or choose the demo.
import { NAME_IMAGE, SAFEHOUSE, SENSITIVITY, SKIES, STAGES } from './config.js';
import { deleteAll, storageUsed } from './night-db.js';
import { canRecord, testMic } from './night.js';
import { getChoices, setChoices } from './safehouse.js';
import { forgetLastNight } from './safehouse-screen.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { hasImages, imageOf, isAllSent, removeImage, setImage } from './images.js';
import { homeLookup, homeSpot, officeLookup, officeSpot } from './missions.js';
import { amountFrom } from './money.js';
import { MOST_STATIONS, addStation, forgetRadio, getStations, moveUp, removeStation, renameStation, setStations, startRadio } from './radio.js';
import { clientId, getPlaylists, isClientId, isConnected, startLogin } from './spotify.js';
import { isLooking, isMissing } from './places.js';
import { ago } from './status.js';
import { title } from './titles.js';
import { getCosts } from './wallet.js';
import { SyncError, connect, forget, getCached, getMine, getSettings, isLive, parseConnection, setMine, useDemo } from './sync.js';

export const PROBLEMS = {
  address: 'That isn’t an Apps Script address. It starts with https://script.google.com/ and ends with /exec.',
  'no-key': 'Fill in the secret key too.',
  key: 'Wrong key. Copy it again from Script Properties.',
  unreachable: 'No answer. Check the address, and that the web app’s access is set to “Anyone”.',
  offline: 'You’re offline.',
  costs: 'A monthly payment needs a name and an amount.',
  server: 'The script answered, but something went wrong there. Run checkSetup in Apps Script.',
  busy: 'Too many requests at once. Wait a minute and try again.',
};

const screen = document.querySelector('#settings');

export const syncedText = () => (getCached()?.at ? `Last synced ${ago(getCached().at)}` : 'Not synced yet');

// Whether my home and my office are on the map, because without them I'd wonder where they went.
function placeStatus(address, spot, without) {
  if (!address) return { text: without };
  if (spot) return { text: `On the map${spot.area ? ` in ${spot.area}` : ''}.` };
  if (isMissing(address)) return { text: 'This address can’t be found, so it isn’t on the map. Check the street, the number and the postcode.', missing: true };
  return { text: isLooking(address) ? 'Finding it on the map…' : 'Not looked up yet. The app tries again at the next sync.' };
}
const STATUS = {
  home: () => placeStatus(homeLookup(), homeSpot(), 'Puts your safehouse on the map. Include the postcode.'),
  office: () => placeStatus(officeLookup(), officeSpot(), 'Puts your office on the map. Open the app there, and “Clock in” is at the office that day.'),
};
const hint = (name) => {
  const { text, missing } = STATUS[name]();
  return html`<span class="settings-hint ${missing && 'missing'}" data-place="${name}">${text}</span>`;
};
// An address can be found, or not, while the settings are open.
export function refreshPlaces() {
  for (const element of screen.querySelectorAll('[data-place]')) {
    const { text, missing } = STATUS[element.dataset.place]();
    element.textContent = text;
    element.classList.toggle('missing', Boolean(missing));
  }
}

const imageTiles = (list) => list.map(({ id, label }) => {
  const image = imageOf(id);
  return html`<div class="image-tile">
    <label><span class="image-frame">${image ? html`<img src="${image}" alt="">` : raw(icon('plus', 22, 2))}</span>${label}
      <input type="file" accept="image/*" data-stage="${id}" aria-label="${image ? 'Change' : 'Add'} the image for ${label}"></label>
    ${image && html`<button type="button" data-remove="${id}" aria-label="Remove the image for ${label}">Remove</button>`}
  </div>`;
});

// My monthly payments, one row each. Without a day it's a mission.
const costRow = ({ id, name, amount, day }) => html`
  <div class="cost-row" data-cost="${id}">
    <input data-cost-name type="text" autocomplete="off" autocapitalize="sentences" maxlength="40" placeholder="Name" aria-label="Name" value="${name}">
    <input data-cost-amount type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="kr" aria-label="Amount in kr" value="${amount}">
    <select data-cost-day aria-label="When">
      <option value="">I pay it</option>
      ${Array.from({ length: 31 }, (_, i) => html`<option value="${i + 1}" ${raw(day === i + 1 ? 'selected' : '')}>Day ${i + 1}</option>`)}
    </select>
    <button type="button" data-remove-cost="${id}" aria-label="Remove ${name || 'this one'}">${raw(icon('close', 16, 2.4))}</button>
  </div>`;
const newCost = () => ({ id: Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join(''), name: '', amount: '', day: null });
// What is in the rows. An amount that isn't one becomes NaN.
const costsIn = (form) => [...form.querySelectorAll('[data-cost]')].map((row) => {
  const typed = row.querySelector('[data-cost-amount]').value.trim();
  return {
    id: row.dataset.cost, name: row.querySelector('[data-cost-name]').value.trim().replace(/\s+/g, ' '),
    amount: typed ? amountFrom(typed) ?? NaN : '', day: Number(row.querySelector('[data-cost-day]').value) || null,
  };
});
const MAX_COSTS = 12; // Code.gs keeps no more

/* ---------- Radio: my Spotify, and which playlists are stations ---------- */

let playlists = null; // mine, once asked in this session
const cover = (image) => (image ? html`<img src="${image}" alt="" referrerpolicy="no-referrer" loading="lazy">` : html`<span class="cover-none"></span>`);

function radioSection() {
  if (!isConnected()) {
    return html`<fieldset class="settings-costs radio-settings" id="radio-settings">
      <legend>Radio</legend>
      <label>Spotify Client ID
        <input name="spotifyClient" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" data-radio-input
               placeholder="32 letters and numbers" value="${clientId()}">
        <span class="settings-hint">From your app at developer.spotify.com, see SETUP.md. Saved on this phone only.</span>
      </label>
      <button type="button" class="button" data-do="spotify-connect">Connect Spotify</button>
    </fieldset>`;
  }
  return html`<fieldset class="settings-costs radio-settings" id="radio-settings">
    <legend>Radio</legend>
    <p class="settings-hint">Spotify is connected on this phone. Pick up to ${MOST_STATIONS} playlists as stations, in the order of the wheel. RADIO OFF is always the last.</p>
    <div data-stations>${stationsEditor()}</div>
    <button type="button" class="button quiet" data-do="spotify-disconnect">Disconnect Spotify</button>
  </fieldset>`;
}

function stationsEditor() {
  const stations = getStations();
  const full = stations.length >= MOST_STATIONS;
  const picked = new Set(stations.map((station) => station.id));
  return html`
    <ol class="station-list">${stations.map((station, i) => html`<li class="station-row">
      ${cover(station.image)}
      <input type="text" data-station-name="${station.id}" data-radio-input maxlength="30" autocomplete="off" spellcheck="false"
             aria-label="Station name for ${station.playlist}" value="${station.name}">
      ${i > 0 ? html`<button type="button" data-station-up="${station.id}" aria-label="Move ${station.name} up">↑</button>` : html`<span class="station-gap"></span>`}
      <button type="button" data-station-remove="${station.id}" aria-label="Remove ${station.name}">${raw(icon('close', 16, 2.4))}</button>
    </li>`)}</ol>
    ${playlists === null ? html`<p class="settings-hint" data-playlists>Loading your playlists…</p>`
      : playlists === false ? html`<p class="settings-hint" data-playlists>Your playlists didn’t load. Close the settings and try again.</p>`
      : html`<p class="settings-hint">Your playlists</p><ul class="playlist-list">${playlists.filter((p) => !picked.has(p.id)).map((p) => html`<li class="playlist-row">
          ${cover(p.image)}<span>${p.name}</span>
          <button type="button" data-playlist-add="${p.id}" ${raw(full ? 'disabled' : '')} aria-label="Add ${p.name} as a station">Add</button>
        </li>`)}</ul>`}`;
}

function loadPlaylists(form) {
  if (!isConnected() || playlists) return;
  getPlaylists().then((list) => { playlists = list; }, (error) => { console.warn('Playlists', error.code || error); playlists = false; })
    .then(() => {
      const box = form.querySelector('[data-stations]');
      if (box && !screen.hidden) render(box, stationsEditor());
      if (playlists === false) playlists = null; // ask again next time
    });
}

/* ---------- The safehouse: the sleep recorder ---------- */

const option = (value, label, now) => html`<option value="${value}" ${raw(String(value) === String(now) ? 'selected' : '')}>${label}</option>`;
function safehouseSection() {
  const c = getChoices();
  return html`<fieldset class="settings-costs safehouse-settings" id="safehouse-settings">
    <legend>Safehouse</legend>
    <p class="settings-hint">The sleep recorder. Only the moments with noise are kept, on this phone only: never sent to your script, never synced.</p>
    <label>Sensitivity
      <select data-safehouse="sensitivity">${Object.entries(SENSITIVITY).map(([value, label]) => option(value, label, c.sensitivity))}</select>
    </label>
    <label>Audio before each sound
      <select data-safehouse="before">${SAFEHOUSE.choices.before.map((n) => option(n, `${n} seconds`, c.before))}</select>
    </label>
    <label>Stop after silence
      <select data-safehouse="silence">${SAFEHOUSE.choices.silence.map((n) => option(n, `${n} seconds`, c.silence))}</select>
    </label>
    <label>Keep recordings
      <select data-safehouse="keepDays">${SAFEHOUSE.choices.keepDays.map((n) => option(n, `${n} days`, c.keepDays))}</select>
    </label>
    <label>Audio details on the night screen
      <select data-safehouse="debug">${option('off', 'Off', c.debug ? 'on' : 'off')}${option('on', 'On', c.debug ? 'on' : 'off')}</select>
    </label>
    <div class="mic-test">
      <button type="button" class="button" data-do="mic-test">Test the microphone</button>
      <div class="mic-meter" data-mic hidden><span data-mic-level></span><i data-mic-line></i></div>
      <p class="settings-hint" data-mic-says role="status">Make a sound: when the bar passes the pink line, the safehouse records.</p>
    </div>
    <p class="settings-hint" data-storage>Storage used: …</p>
    <button type="button" class="button quiet" data-do="delete-recordings">Delete all recordings</button>
  </fieldset>`;
}

let stopTest = null; // the mic test, while it runs
let disarm = 0;       // "Delete all recordings" asks once more for 3 seconds
function endMicTest(form) {
  stopTest?.();
  stopTest = null;
  const button = form?.querySelector('[data-do="mic-test"]');
  if (button) { button.textContent = 'Test the microphone'; form.querySelector('[data-mic]').hidden = true; }
}
// −80 dBFS on the left, 0 on the right, like night mode
const across = (db) => `${Math.min(100, Math.max(0, ((db + 80) / 80) * 100)).toFixed(1)}%`;
async function micTest(form) {
  if (stopTest) { endMicTest(form); return; }
  const says = form.querySelector('[data-mic-says]');
  if (!canRecord()) { says.textContent = 'This browser can’t record.'; return; }
  try {
    stopTest = await testMic(getChoices().sensitivity, ({ level, threshold, state }) => {
      form.querySelector('[data-mic-level]').style.width = across(level);
      form.querySelector('[data-mic-line]').style.left = across(threshold);
      says.textContent = state === 'warm' ? 'Listening to the room…'
        : level < -90 ? 'The microphone hears nothing at all. Is another app using it?'
          : `Room ${Math.round(level)} dB · the line is at ${Math.round(threshold)} dB${level > threshold ? ' · this would be recorded' : ''}`;
    });
  } catch {
    says.textContent = 'No microphone. Allow it when the iPhone asks, then try again.';
    return;
  }
  form.querySelector('[data-mic]').hidden = false;
  form.querySelector('[data-do="mic-test"]').textContent = 'Stop the test';
}
async function showStorage(form) {
  const used = await storageUsed();
  const line = form.querySelector('[data-storage]');
  if (line) line.textContent = used ? `Storage used by this app: ${used}.` : 'This browser doesn’t say how much storage is used.';
}

const driveStatus = () => (!hasImages() ? '' : isAllSent() ? 'All images are in your Google Drive too.'
  : 'Not all images are in your Google Drive yet. If this stays, run checkSetup in Apps Script and allow Google Drive.');

// Resolves when the screen closes: true if the choice or the connection changed.
export function openSettings({ firstRun = false, at = null, says = '' } = {}) {
  const saved = getSettings();
  const live = isLive();
  const mine = { home: getMine('home'), office: getMine('office'), name: getMine('name'), job: getMine('job') };
  render(screen, html`
    <form class="settings-in" novalidate>
      <div class="settings-top">
        <h1>${firstRun ? 'Get connected' : title('settings', 'Settings')}</h1>
        ${!firstRun && html`<button type="button" class="card-close" data-do="close" aria-label="Close">${raw(icon('close', 18, 2.4))}</button>`}
      </div>
      <p class="settings-intro">Connect your own calendar, email and reminders, or play with made-up missions.</p>
      ${live && html`<p class="settings-synced" data-synced>${syncedText()}</p>`}
      <label>Web app address
        <input name="address" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="https://script.google.com/…/exec" value="${saved?.url || ''}">
      </label>
      <label>Secret key
        <input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false">
      </label>
      <label>Home address
        <input name="home" type="text" autocomplete="street-address" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Street 12, 2200 København N" value="${mine.home}">
        ${hint('home')}
      </label>
      <label>Office address
        <input name="office" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Street 12, 1620 København V" value="${mine.office}">
        ${hint('office')}
      </label>
      <label>My job
        <input name="job" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Company, company.com" value="${mine.job}">
        <span class="settings-hint">Your employer, and the part after the @ in your work email. The app then knows which meetings are work.</span>
      </label>
      <label>Character name
        <input name="nickname" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="24"
               placeholder="Player One" value="${mine.name}">
      </label>
      ${live && html`<fieldset class="settings-costs">
        <legend>Cash</legend>
        <p class="settings-hint">Spendable is your Revolut and Danske balances together. Set it or correct it on the Cash screen, from the Character tab.</p>
        <p class="settings-hint">Monthly payments: “I pay it” makes it a mission, due the day before payday. With a day, it comes off your cash by itself.</p>
        <div data-costs>${getCosts().map(costRow)}</div>
        <button type="button" class="button" data-do="add-cost">Add a payment</button>
      </fieldset>
      <fieldset class="settings-images">
        <legend>Character images</legend>
        <div class="image-tiles" data-tiles="stages">${imageTiles(STAGES)}</div>
        <p class="settings-hint">One for each body, from skinny to buff. Upright images fit best. A see-through PNG or a plain dark background lets the skyline show.</p>
      </fieldset>
      <fieldset class="settings-images">
        <legend>Skyline images</legend>
        <div class="image-tiles skies" data-tiles="skies">${imageTiles(SKIES)}</div>
        <p class="settings-hint">Behind your character, by the real sun in Copenhagen.</p>
      </fieldset>
      <fieldset class="settings-images">
        <legend>Name image</legend>
        <div class="image-tiles name" data-tiles="name">${imageTiles([NAME_IMAGE])}</div>
        <p class="settings-hint">Your name as lettering, on the Character tab instead of the text. A see-through PNG works best. You can also put it in the “Missions images” folder of your Google Drive as name.png.</p>
        <p class="settings-hint" data-images role="status">${driveStatus()}</p>
      </fieldset>`}
      ${!firstRun && radioSection()}
      ${!firstRun && safehouseSection()}
      <p class="settings-problem" role="alert"></p>
      <button class="button primary">${live ? 'Save' : 'Connect'}</button>
      ${(firstRun || live) && html`<button type="button" class="button" data-do="demo">${live ? 'Switch to the demo' : 'Play the demo'}</button>`}
      ${saved?.url && html`<button type="button" class="button quiet" data-do="forget">Forget this connection</button>`}
      <p class="settings-note">The address and the key are saved in this browser only. Your addresses, names, job, payments and cash are also saved in your own script, and the images in your own Google Drive.</p>
    </form>`);

  const form = screen.querySelector('form');
  form.key.value = saved?.key || ''; // not in the HTML above
  const problem = screen.querySelector('.settings-problem');
  screen.hidden = false;
  screen.scrollTop = 0;
  if (says) problem.textContent = says;
  if (at) screen.querySelector(`#${at}`)?.scrollIntoView({ block: 'start' });
  loadPlaylists(form);
  if (!firstRun) showStorage(form);

  let imagesChanged = false;
  return new Promise((resolve) => {
    const close = (changed) => {
      endMicTest(form);
      screen.hidden = true;
      screen.replaceChildren(); // don't leave the key in the page
      document.removeEventListener('keydown', onKey);
      resolve(changed);
    };
    const onKey = (event) => { if (event.key === 'Escape' && !firstRun) close(imagesChanged); };
    document.addEventListener('keydown', onKey);

    form.addEventListener('click', (event) => {
      const action = event.target.closest('[data-do]')?.dataset.do;
      const gone = event.target.closest('[data-remove-cost]');
      if (gone) gone.closest('[data-cost]').remove();
      if (action === 'add-cost' && form.querySelectorAll('[data-cost]').length < MAX_COSTS) {
        const box = document.createElement('div');
        render(box, costRow(newCost()));
        const row = box.firstElementChild;
        form.querySelector('[data-costs]').append(row);
        row.querySelector('input').focus();
      }
      if (action === 'close') close(imagesChanged);
      if (action === 'spotify-connect') {
        const id = form.spotifyClient.value;
        if (!isClientId(id)) { problem.textContent = 'That isn’t a Client ID. Copy it from your app at developer.spotify.com: 32 letters and numbers.'; return; }
        startLogin(id).catch(() => { problem.textContent = 'This browser can’t connect to Spotify.'; });
      }
      if (action === 'spotify-disconnect') {
        forgetRadio();
        playlists = null;
        const box = document.createElement('div');
        render(box, radioSection());
        form.querySelector('#radio-settings').replaceWith(box.firstElementChild);
      }
      const stationChange = (change) => {
        setStations(change(getStations()));
        render(form.querySelector('[data-stations]'), stationsEditor());
        startRadio();
      };
      const up = event.target.closest('[data-station-up]')?.dataset.stationUp;
      const out = event.target.closest('[data-station-remove]')?.dataset.stationRemove;
      const add = event.target.closest('[data-playlist-add]')?.dataset.playlistAdd;
      if (up) stationChange((list) => moveUp(list, up));
      if (out) stationChange((list) => removeStation(list, out));
      if (add) stationChange((list) => addStation(list, playlists.find((p) => p.id === add)));
      if (action === 'mic-test') micTest(form);
      if (action === 'delete-recordings') {
        const button = event.target.closest('[data-do]');
        // Twice, because they can't come back
        if (!button.classList.contains('armed')) {
          button.classList.add('armed');
          button.textContent = 'Tap again to delete every recording';
          disarm = setTimeout(() => { button.classList.remove('armed'); button.textContent = 'Delete all recordings'; }, 3000);
        } else {
          clearTimeout(disarm);
          button.classList.remove('armed');
          deleteAll().then(() => { forgetLastNight(); button.textContent = 'All recordings are deleted'; showStorage(form); }, () => { button.textContent = 'Couldn’t delete them. Try again'; });
        }
      }
      if (action === 'demo') { useDemo(); close(true); }
      if (action === 'forget') { forget(); close(true); }
    });

    // Images are saved right away, and sent when the settings close.
    const changeImage = async (work) => {
      const says = form.querySelector('[data-images]');
      says.textContent = 'Saving…';
      try {
        await work();
        imagesChanged = true;
        says.textContent = 'Saved on this phone. It goes to your Google Drive when you close the settings.';
      } catch (error) {
        console.error(error);
        says.textContent = 'That image doesn’t work. Try another one.';
      }
      render(form.querySelector('[data-tiles="stages"]'), html`${imageTiles(STAGES)}`);
      render(form.querySelector('[data-tiles="skies"]'), html`${imageTiles(SKIES)}`);
      render(form.querySelector('[data-tiles="name"]'), html`${imageTiles([NAME_IMAGE])}`);
    };
    // A station's name is saved as I type. Enter there mustn't connect the script.
    form.addEventListener('input', ({ target }) => {
      if (target.dataset.stationName) setStations(renameStation(getStations(), target.dataset.stationName, target.value));
    });
    form.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.dataset?.radioInput !== undefined) { event.preventDefault(); event.target.blur(); }
    });
    form.addEventListener('change', ({ target }) => {
      if (target.dataset.stage && target.files[0]) changeImage(() => setImage(target.dataset.stage, target.files[0]));
      const name = target.dataset.safehouse;
      if (name) {
        setChoices({ [name]: name === 'sensitivity' ? target.value : name === 'debug' ? target.value === 'on' : Number(target.value) });
        if (name === 'sensitivity' && stopTest) { endMicTest(form); micTest(form); }
      }
    });
    form.addEventListener('click', ({ target }) => {
      const stage = target.closest('[data-remove]')?.dataset.remove;
      if (stage) changeImage(() => removeImage(stage));
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const buttons = [...form.querySelectorAll('button')];
      const submit = form.querySelector('.primary');
      problem.textContent = '';
      try {
        const connection = parseConnection(form.address.value, form.key.value);
        const typed = { home: form.home.value, office: form.office.value, name: form.nickname.value, job: form.job.value };
        const changed = Object.fromEntries(Object.entries(typed)
          .map(([name, text]) => [name, text.trim().replace(/\s+/g, ' ')])
          .filter(([name, text]) => text !== mine[name]));
        if (live) {
          const costs = costsIn(form).filter((cost) => cost.name || cost.amount !== '');
          if (costs.some((cost) => !cost.name || !(cost.amount > 0))) throw new SyncError('costs');
          const plain = (list) => JSON.stringify(list.map(({ id, name, amount, day }) => ({ id, name, amount, day })));
          const before = getCosts();
          // `since` is the script's: when I added it, or changed its day.
          if (plain(costs) !== plain(before)) {
            const since = (cost) => before.find((old) => old.id === cost.id && old.day === cost.day)?.since;
            changed.costs = costs.length ? JSON.stringify(costs.map((cost) => ({ ...cost, since: since(cost) }))) : '';
          }
        }
        if (live && connection.url === saved.url && connection.key === saved.key) {
          // Nothing to connect, so this also works offline.
          Object.entries(changed).forEach(([name, text]) => setMine(name, text));
          close(true);
          return;
        }
        buttons.forEach((b) => { b.disabled = true; });
        submit.textContent = 'Connecting…';
        await connect(connection, changed);
        close(true);
      } catch (error) {
        if (!(error instanceof SyncError)) console.error(error);
        problem.textContent = PROBLEMS[error.code] || PROBLEMS.server;
        buttons.forEach((b) => { b.disabled = false; });
        submit.textContent = live ? 'Save' : 'Connect';
      }
    });
  });
}
