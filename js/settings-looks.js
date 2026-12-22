// Settings → LOOKS: the images of my character, the skyline and my name. Saved at once, and sent to my Drive when the settings close.
import { NAME_IMAGE, SKIES, STAGES } from './config.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { hasImages, imageOf, isAllSent, removeImage, setImage } from './images.js';
import { onlyLive } from './settings-parts.js';
import { isLive } from './sync.js';

const TILES = { stages: STAGES, skies: SKIES, name: [NAME_IMAGE] };
const tiles = (list) => list.map(({ id, label }) => {
  const image = imageOf(id);
  return html`<div class="image-tile">
    <label><span class="image-frame">${image ? html`<img src="${image}" alt="">` : raw(icon('plus', 22, 2))}</span>${label}
      <input type="file" accept="image/*" data-stage="${id}" aria-label="${image ? 'Change' : 'Add'} the image for ${label}"></label>
    ${image && html`<button type="button" data-remove="${id}" aria-label="Remove the image for ${label}">Remove</button>`}
  </div>`;
});
const driveStatus = () => (!hasImages() ? 'Images you add are also kept in your own Google Drive.' : isAllSent() ? 'All images are in your Google Drive too.'
  : 'Not all images are in your Google Drive yet. They go there when you close the settings. If this stays, run checkSetup in Apps Script and allow Google Drive.');

let isWorking = false;
export const looks = {
  id: 'looks', name: 'Looks', icon: 'shirt',
  view: () => (!isLive() ? onlyLive('Images of your own are for your own game.') : html`
    <fieldset class="settings-images">
      <legend>Character images</legend>
      <div class="image-tiles" data-tiles="stages">${tiles(STAGES)}</div>
      <p class="settings-hint">One for each body, from skinny to buff. Upright images fit best. A see-through PNG or a plain dark background lets the skyline show.</p>
    </fieldset>
    <fieldset class="settings-images">
      <legend>Skyline images</legend>
      <div class="image-tiles skies" data-tiles="skies">${tiles(SKIES)}</div>
      <p class="settings-hint">Behind your character, by the real sun in Copenhagen.</p>
    </fieldset>
    <fieldset class="settings-images">
      <legend>Name image</legend>
      <div class="image-tiles name" data-tiles="name">${tiles([NAME_IMAGE])}</div>
      <p class="settings-hint">Your name as lettering, on the Character tab instead of the text. A see-through PNG works best. You can also put it in the “Missions images” folder of your Google Drive as name.png.</p>
    </fieldset>
    <h2 class="set-sub">Google Drive</h2>
    <p class="settings-hint" data-images role="status">${driveStatus()}</p>`),
  status: ({ live }) => ({ text: !live || !hasImages() ? '' : isAllSent() ? 'In your Drive' : 'Not all in Drive yet' }),
  refresh(form) { const says = form.querySelector('[data-images]'); if (says && !isWorking) says.textContent = driveStatus(); },
  start({ form, says, changed, problem, refresh }) {
    const change = async (work) => {
      isWorking = true;
      problem('');
      form.querySelector('[data-images]').textContent = 'Saving…';
      try {
        await work();
        changed();
        says('Saved');
      } catch (error) {
        console.error(error);
        problem('That image doesn’t work. Try another one.');
      }
      isWorking = false;
      for (const [name, list] of Object.entries(TILES)) render(form.querySelector(`[data-tiles="${name}"]`), html`${tiles(list)}`);
      refresh();
    };
    form.addEventListener('change', ({ target }) => { if (target.dataset.stage && target.files[0]) change(() => setImage(target.dataset.stage, target.files[0])); });
    form.addEventListener('click', ({ target }) => {
      const id = target.closest('[data-remove]')?.dataset.remove;
      if (id) change(() => removeImage(id));
    });
  },
};
