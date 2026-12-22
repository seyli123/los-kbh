// "Make it a mission": the title, the day and maybe a time of a place on the map. Near the top, above the keyboard.
import { dayOf } from './character.js';
import { html, render } from './html.js';
import { make, problemWith } from './made.js';

const box = document.querySelector('#make');
let done = null;
export const isMakeOpen = () => !box.hidden;

// Resolves to { id, date }, or null when I close it.
export function askMission(place) {
  closeMake();
  const today = dayOf(new Date());
  render(box, html`
    <form class="prompt-in" novalidate>
      <h2 id="make-title">Make it a mission</h2>
      <p>${[place.name, place.area].filter(Boolean).join(' · ')}</p>
      <label class="prompt-note"><span>Title</span><input name="title" type="text" autocomplete="off" autocapitalize="sentences" maxlength="70" value="${place.name}"></label>
      <div class="make-when">
        <label class="prompt-note"><span>Day</span><input name="date" type="date" min="${today}" value="${today}"></label>
        <label class="prompt-note"><span>Time (optional)</span><input name="time" type="time"></label>
      </div>
      <p class="settings-problem" role="alert"></p>
      <button class="next-go make-go">Add mission</button>
      <button type="button" class="button quiet" data-make="close">Not now</button>
    </form>`);
  box.hidden = false;
  const form = box.querySelector('form');
  form.elements.title.focus({ preventScroll: true });
  return new Promise((resolve) => {
    done = resolve;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const [title, date, time] = ['title', 'date', 'time'].map((name) => form.elements[name].value);
      const problem = problemWith({ title, date }, today);
      if (problem) { form.querySelector('.settings-problem').textContent = problem; return; }
      document.activeElement?.blur(); // the keyboard goes first
      closeMake({ id: make(place, { title, date, time: time.slice(0, 5) || null }), date });
    });
  });
}
export function closeMake(answer = null) {
  box.hidden = true;
  box.replaceChildren();
  done?.(answer);
  done = null;
}
box.addEventListener('click', (event) => { if (event.target === box || event.target.closest('[data-make="close"]')) closeMake(); });
