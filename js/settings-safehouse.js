// Settings → SAFEHOUSE: the sleep recorder. Saved at once.
import { SAFEHOUSE, SENSITIVITY } from './config.js';
import { html } from './html.js';
import { deleteAll } from './night-db.js';
import { canRecord, testMic } from './night.js';
import { getChoices, setChoices } from './safehouse.js';
import { forgetLastNight } from './safehouse-screen.js';
import { askStorage } from './settings-menu.js';
import { isSecondTap, option } from './settings-parts.js';

let stopTest = null; // the mic test, while it runs
let testing = 0;     // the last one that was asked for
function endMicTest(form) {
  testing++;
  stopTest?.();
  stopTest = null;
  form.querySelector('[data-do="mic-test"]').textContent = 'Test the microphone';
  form.querySelector('[data-mic]').hidden = true;
}
// −80 dBFS on the left, 0 on the right, like night mode
const across = (db) => `${Math.min(100, Math.max(0, ((db + 80) / 80) * 100)).toFixed(1)}%`;
async function micTest(form) {
  if (stopTest) { endMicTest(form); return; }
  const says = form.querySelector('[data-mic-says]');
  if (!canRecord()) { says.textContent = 'This browser can’t record.'; return; }
  const mine = ++testing;
  try {
    const stop = await testMic(getChoices().sensitivity, ({ level, threshold, state }) => {
      form.querySelector('[data-mic-level]').style.width = across(level);
      form.querySelector('[data-mic-line]').style.left = across(threshold);
      says.textContent = state === 'warm' ? 'Listening to the room…'
        : level < -90 ? 'The microphone hears nothing at all. Is another app using it?'
          : `Room ${Math.round(level)} dB · the line is at ${Math.round(threshold)} dB${level > threshold ? ' · this would be recorded' : ''}`;
    });
    if (mine !== testing) { stop(); return; } // I left the page while the iPhone asked
    stopTest = stop;
  } catch {
    says.textContent = 'No microphone. Allow it when the iPhone asks, then try again.';
    return;
  }
  form.querySelector('[data-mic]').hidden = false;
  form.querySelector('[data-do="mic-test"]').textContent = 'Stop the test';
}
async function showStorage(form) {
  const used = await askStorage();
  form.querySelector('[data-storage]').textContent = used ? `Storage used by this app: ${used}.` : 'This browser doesn’t say how much storage is used.';
}

const NUMBERS = ['before', 'silence', 'keepDays'];
export const safehouse = {
  id: 'safehouse', name: 'Safehouse', icon: 'house',
  view() {
    const c = getChoices();
    return html`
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
      <button type="button" class="button quiet" data-do="delete-recordings">Delete all recordings</button>`;
  },
  status: ({ storage }) => ({ text: storage ? `${storage} used` : '' }),
  drawn: showStorage,
  start({ form, says, refresh }) {
    form.addEventListener('change', ({ target }) => {
      const name = target.dataset.safehouse;
      if (!name) return;
      setChoices({ [name]: NUMBERS.includes(name) ? Number(target.value) : name === 'debug' ? target.value === 'on' : target.value });
      says('Saved');
      if (name === 'sensitivity' && stopTest) { endMicTest(form); micTest(form); }
    });
    form.addEventListener('click', ({ target }) => {
      const button = target.closest('[data-do]');
      if (button?.dataset.do === 'mic-test') micTest(form);
      if (button?.dataset.do === 'delete-recordings' && isSecondTap(button, 'Tap again to delete every recording')) {
        deleteAll().then(() => { forgetLastNight(); button.textContent = 'All recordings are deleted'; return showStorage(form); }).then(refresh, () => { button.textContent = 'Couldn’t delete them. Try again'; });
      }
    });
    // Not behind another app
    const onHide = () => { if (document.hidden && stopTest) endMicTest(form); };
    document.addEventListener('visibilitychange', onHide);
    return () => { document.removeEventListener('visibilitychange', onHide); endMicTest(form); };
  },
};
