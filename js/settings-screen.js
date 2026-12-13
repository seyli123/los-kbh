// The screen where I connect my Apps Script, or choose the demo.
import { STAGES } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { homeLookup, homeSpot, officeLookup, officeSpot } from './missions.js';
import { isLooking } from './places.js';
import { imageOf, removeImage, setImage } from './portraits.js';
import { ago } from './status.js';
import { SyncError, connect, forget, getCached, getMine, getSettings, isLive, parseConnection, setMine, useDemo } from './sync.js';

export const PROBLEMS = {
  address: 'That isn’t an Apps Script address. It starts with https://script.google.com/ and ends with /exec.',
  'no-key': 'Fill in the secret key too.',
  key: 'Wrong key. Copy it again from Script Properties.',
  unreachable: 'No answer. Check the address, and that the web app’s access is set to “Anyone”.',
  offline: 'You’re offline.',
  server: 'The script answered, but something went wrong there. Run checkSetup in Apps Script.',
};

const screen = document.querySelector('#settings');

export const syncedText = () => (getCached()?.at ? `Last synced ${ago(getCached().at)}` : 'Not synced yet');

// Whether the safehouse is on the map, because without it I'd wonder where it went.
function placeStatus(address, spot, without) {
  if (!address) return without;
  if (spot) return `On the map${spot.area ? ` in ${spot.area}` : ''}.`;
  return isLooking(address) ? 'Finding it on the map…' : 'Not on the map yet. Check the street, the number and the postcode.';
}
const homeStatus = () => placeStatus(homeLookup(), homeSpot(), 'Puts your safehouse on the map. Include the postcode.');
const officeStatus = () => placeStatus(officeLookup(), officeSpot(), 'Open the app there, and “Clock in” is at the office that day.');

const imageTiles = () => STAGES.map(({ id, label }) => {
  const image = imageOf(id);
  return html`<div class="image-tile">
    <label><span class="image-frame">${image ? html`<img src="${image}" alt="">` : raw(icon('plus', 22, 2))}</span>${label}
      <input type="file" accept="image/*" data-stage="${id}" aria-label="${image ? 'Change' : 'Add'} the image for ${label}"></label>
    ${image && html`<button type="button" data-remove="${id}" aria-label="Remove the image for ${label}">Remove</button>`}
  </div>`;
});

// Resolves when the screen closes: true if the choice or the connection changed.
export function openSettings({ firstRun = false } = {}) {
  const saved = getSettings();
  const live = isLive();
  const mine = { home: getMine('home'), office: getMine('office'), name: getMine('name') };
  render(screen, html`
    <form class="settings-in" novalidate>
      <div class="settings-top">
        <h1>${firstRun ? 'Get connected' : 'Settings'}</h1>
        ${!firstRun && html`<button type="button" class="card-close" data-do="close" aria-label="Close">${raw(icon('close', 18, 2.4))}</button>`}
      </div>
      <p class="settings-intro">Connect your own calendar, email and reminders, or play with made-up missions.</p>
      ${live && html`<p class="settings-synced" data-synced>${syncedText()}</p>`}
      <label>Web app address
        <input name="address" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="https://script.google.com/…/exec" value="${saved?.url || ''}">
      </label>
      <label>Secret key
        <input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${saved?.key || ''}">
      </label>
      <label>Home address
        <input name="home" type="text" autocomplete="street-address" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Street 12, 2200 København N" value="${mine.home}">
        <span class="settings-hint">${homeStatus()}</span>
      </label>
      <label>Office address
        <input name="office" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="150"
               placeholder="Street 12, 1620 København V" value="${mine.office}">
        <span class="settings-hint">${officeStatus()}</span>
      </label>
      <label>Character name
        <input name="nickname" type="text" autocomplete="off" autocapitalize="words" spellcheck="false" maxlength="24"
               placeholder="Player One" value="${mine.name}">
      </label>
      ${live && html`<fieldset class="settings-images">
        <legend>Character images</legend>
        <div class="image-tiles">${imageTiles()}</div>
        <p class="settings-hint" data-images role="status">One for each body, from skinny to buff. Upright images fit best.</p>
      </fieldset>`}
      <p class="settings-problem" role="alert"></p>
      <button class="button primary">${live ? 'Save' : 'Connect'}</button>
      ${(firstRun || live) && html`<button type="button" class="button" data-do="demo">${live ? 'Switch to the demo' : 'Play the demo'}</button>`}
      ${saved?.url && html`<button type="button" class="button quiet" data-do="forget">Forget this connection</button>`}
      <p class="settings-note">The address and the key are saved in this browser only. Your addresses, name and character images are also saved in your own script.</p>
    </form>`);

  const form = screen.querySelector('form');
  const problem = screen.querySelector('.settings-problem');
  screen.hidden = false;
  screen.scrollTop = 0;

  let imagesChanged = false;
  return new Promise((resolve) => {
    const close = (changed) => {
      screen.hidden = true;
      screen.replaceChildren(); // don't leave the key in the page
      document.removeEventListener('keydown', onKey);
      resolve(changed);
    };
    const onKey = (event) => { if (event.key === 'Escape' && !firstRun) close(imagesChanged); };
    document.addEventListener('keydown', onKey);

    form.addEventListener('click', (event) => {
      const action = event.target.closest('[data-do]')?.dataset.do;
      if (action === 'close') close(imagesChanged);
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
        says.textContent = 'Saved.';
      } catch (error) {
        console.error(error);
        says.textContent = 'That image doesn’t work. Try another one.';
      }
      render(form.querySelector('.image-tiles'), imageTiles());
    };
    form.addEventListener('change', ({ target }) => {
      if (target.dataset.stage && target.files[0]) changeImage(() => setImage(target.dataset.stage, target.files[0]));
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
        const typed = { home: form.home.value, office: form.office.value, name: form.nickname.value };
        const changed = Object.fromEntries(Object.entries(typed)
          .map(([name, text]) => [name, text.trim().replace(/\s+/g, ' ')])
          .filter(([name, text]) => text !== mine[name]));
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
