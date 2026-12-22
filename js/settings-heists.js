// Settings → HEISTS: my big savings goals and their prep steps.
import { dayOf } from './character.js';
import { HEIST } from './config.js';
import { suggestCut } from './heist.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { amountFrom, kr } from './money.js';
import { FieldError, count, isSecondTap, newId, onlyLive, words } from './settings-parts.js';
import { isLive, noteHeist } from './sync.js';
import { getHeists, getTake } from './wallet.js';

const today = () => dayOf(new Date());
const stepRow = ({ id, title: name, due, estimate, pocket }) => html`
  <div class="heist-step-row" data-heist-step="${id}">
    <input data-step="title" type="text" autocomplete="off" autocapitalize="sentences" maxlength="70" placeholder="Book the hotel" aria-label="Prep step" value="${name}">
    <button type="button" data-remove-step aria-label="Remove ${name || 'this step'}">${raw(icon('close', 16, 2.4))}</button>
    <label>Before<input data-step="due" type="date" value="${due || ''}"></label>
    <label>Estimate<input data-step="estimate" type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="kr" value="${estimate || ''}"></label>
    <label class="heist-check"><input data-step="pocket" type="checkbox" ${raw(pocket ? 'checked' : '')}><span>Paid from the savings pocket</span></label>
  </div>`;
const heistRow = ({ id, name, target, deadline, cut, autoCut, steps }, i) => html`
  <details class="heist-row" data-heist="${id}" data-id="${id}" ${raw(i === 0 || !name ? 'open' : '')}>
    <summary><span data-heist-name>${name || 'New heist'}</span><small>${i === 0 ? 'Active' : 'Queued'}</small></summary>
    <div class="heist-row-in">
      <label>Name<input data-h="name" type="text" autocomplete="off" autocapitalize="words" maxlength="40" placeholder="The Rome Job" value="${name}"></label>
      <div class="heist-two">
        <label>Target<input data-h="target" type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="kr" value="${target || ''}"></label>
        <label>Deadline<input data-h="deadline" type="date" value="${deadline || ''}"></label>
      </div>
      <label>Cut per payday<input data-h="cut" type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="kr" value="${cut || ''}"></label>
      <div class="heist-suggest"><span class="settings-hint" data-suggest></span><button type="button" data-do="use-cut" hidden>Use it</button></div>
      <label class="heist-check"><input data-h="autoCut" type="checkbox" ${raw(autoCut ? 'checked' : '')}><span>Payday cut is automatic (I have a recurring transfer)</span></label>
      <p class="heist-steps-title">Prep steps</p>
      <div data-heist-steps>${steps.map(stepRow)}</div>
      <button type="button" class="button" data-do="add-step">Add a prep step</button>
      <button type="button" class="button quiet" data-do="remove-heist">Remove this heist</button>
    </div>
  </details>`;

const typedAmount = (text) => (text.trim() ? amountFrom(text) ?? NaN : null);
// What is in the form. An amount that isn't one becomes NaN, an empty one null. An empty cut is the suggested one.
const heistIn = (row) => {
  const value = (name) => row.querySelector(`[data-h="${name}"]`).value;
  return {
    id: row.dataset.heist, name: words(value('name')), target: typedAmount(value('target')), deadline: value('deadline'),
    cut: typedAmount(value('cut')), autoCut: row.querySelector('[data-h="autoCut"]').checked,
    steps: [...row.querySelectorAll('[data-heist-step]')].map((step) => {
      const field = (name) => step.querySelector(`[data-step="${name}"]`);
      return { id: step.dataset.heistStep, title: words(field('title').value), due: field('due').value || undefined, estimate: typedAmount(field('estimate').value) ?? undefined, pocket: field('pocket').checked || undefined };
    }).filter((step) => step.title || step.due || step.estimate !== undefined),
  };
};
const isEmpty = (heist) => !heist.name && heist.target === null && !heist.deadline && heist.cut === null && !heist.steps.length;
// Without the new ones that have nothing in them
const heistsIn = (form) => [...form.querySelectorAll('[data-heist]')].map(heistIn).filter((heist) => drawn.some((h) => h.id === heist.id) || !isEmpty(heist));

// The first thing that's wrong: { id, step, field, text }, or null. A deadline that has passed is only fine when it was there already.
export function heistProblem(heists, before, day) {
  for (const { id, name, target, deadline, cut, steps } of heists) {
    if (!name) return { id, field: 'name', text: 'Give the heist a name.' };
    if (!(target > 0)) return { id, field: 'target', text: 'Type a target in kroner, like 12,000.' };
    if (!deadline) return { id, field: 'deadline', text: 'Pick a deadline.' };
    if (deadline <= day && deadline !== before.find((h) => h.id === id)?.deadline) return { id, field: 'deadline', text: 'Pick a deadline that is still to come.' };
    if (Number.isNaN(cut)) return { id, field: 'cut', text: 'That isn’t an amount. Leave it empty for the suggested cut.' };
    for (const step of steps) {
      if (!step.title) return { id, step: step.id, field: 'title', text: 'Give this step a title.' };
      if (Number.isNaN(step.estimate)) return { id, step: step.id, field: 'estimate', text: 'That isn’t an amount. You can leave it empty.' };
    }
  }
  return null;
}
// What changed: [[id, heist or { gone: true }]]. `before` is what the page began with, `cutFor` the suggested cut of one.
export function heistChanges(heists, before, { cutFor = () => null, now = Date.now() } = {}) {
  const changes = before.filter((h) => !heists.some(({ id }) => id === h.id)).map((h) => [h.id, { gone: true }]);
  const plain = (h) => JSON.stringify([h.name, h.target, h.deadline, h.cut || 0, Boolean(h.autoCut), h.steps.map((s) => [s.id, s.title, s.due || '', s.estimate || 0, Boolean(s.pocket)])]);
  heists.forEach((heist, i) => {
    const old = before.find((h) => h.id === heist.id);
    const full = { ...heist, cut: heist.cut ?? cutFor(heist) ?? 0, steps: heist.steps.map((step) => ({ ...step, estimate: step.estimate || undefined })) };
    // A millisecond apart, so the first one I typed is the first one
    if (!old || plain(full) !== plain(old)) changes.push([heist.id, { ...full, created: old?.created || new Date(now + i).toISOString() }]);
  });
  return changes;
}

const suggestionFor = ({ id, target, deadline }) => (target > 0 && deadline ? suggestCut({ target, deadline }, getTake(id), today()) : null);
function showSuggestion(row) {
  const heist = heistIn(row);
  const found = suggestionFor(heist);
  const taken = getTake(heist.id);
  row.querySelector('[data-suggest]').textContent = !found ? 'With a target and a deadline, the app suggests a cut.'
    : found.cut === null ? 'No payday left before the deadline.'
      : `Suggested: ${kr(found.cut)}. ${taken ? `${kr(taken)} is in the take, and ` : ''}${found.left} ${found.left === 1 ? 'payday is' : 'paydays are'} left.`;
  row.querySelector('[data-do="use-cut"]').hidden = !found?.cut || heist.cut === found.cut;
}

const inBox = (content) => { const box = document.createElement('div'); render(box, content); return box.firstElementChild; };
let drawn = [];
export const heists = {
  id: 'heists', name: 'Heists', icon: 'mask',
  view() {
    drawn = getHeists().filter((h) => !h.over);
    if (!isLive()) {
      return html`${onlyLive('These are the demo’s heists. With your own game, you plan yours here.')}
        <ul class="set-list">${drawn.map(({ name, target, steps }) => html`<li><b>${name}</b><span>${kr(target)} · ${count(steps.length, 'prep step')}</span></li>`)}</ul>`;
    }
    return html`<p class="settings-hint">Something big to save for. One is active, the next ones wait. Every prep step becomes a mission.</p>
      <div data-heists>${drawn.map(heistRow)}</div>
      <button type="button" class="button" data-do="add-heist">Plan a heist</button>`;
  },
  drawn: (form) => { for (const row of form.querySelectorAll('[data-heist]')) showSuggestion(row); },
  status: ({ heist }) => ({ text: heist ? count(heist.steps.length, 'prep step') : '' }),
  // As typed, or an estimate that isn't an amount would look like an empty one
  state: (form) => (isLive() ? JSON.stringify(heistsIn(form), (key, value) => (Number.isNaN(value) ? 'NaN' : value)) : ''),
  start({ form }) {
    form.addEventListener('click', ({ target }) => {
      const heist = target.closest('[data-heist]');
      const button = target.closest('[data-do]');
      const action = button?.dataset.do;
      if (action === 'add-heist') {
        const list = form.querySelector('[data-heists]');
        if (list.childElementCount >= HEIST.most) return;
        const row = inBox(heistRow({ id: newId(), name: '', steps: [] }, list.childElementCount));
        list.append(row);
        showSuggestion(row);
        row.querySelector('input').focus();
      } else if (action === 'add-step' && heist.querySelectorAll('[data-heist-step]').length < HEIST.steps) {
        const row = inBox(stepRow({ id: newId(), title: '' }));
        heist.querySelector('[data-heist-steps]').append(row);
        row.querySelector('input').focus();
      } else if (action === 'use-cut') {
        heist.querySelector('[data-h="cut"]').value = suggestionFor(heistIn(heist)).cut;
        showSuggestion(heist);
      } else if (action === 'remove-heist' && isSecondTap(button, 'Tap again to remove it')) heist.remove();
      target.closest('[data-remove-step]')?.closest('[data-heist-step]').remove();
    });
    form.addEventListener('input', ({ target }) => {
      const heist = target.closest('[data-heist]');
      if (heist) showSuggestion(heist);
      if (target.dataset.h === 'name') heist.querySelector('[data-heist-name]').textContent = target.value.trim() || 'New heist';
    });
  },
  save(form) {
    const typed = heistsIn(form);
    const wrong = heistProblem(typed, drawn, today());
    if (wrong) {
      const row = form.querySelector(`[data-heist="${wrong.id}"]`);
      throw new FieldError(wrong.step ? row.querySelector(`[data-heist-step="${wrong.step}"] [data-step="${wrong.field}"]`) : row.querySelector(`[data-h="${wrong.field}"]`), wrong.text);
    }
    heistChanges(typed, drawn, { cutFor: (heist) => suggestionFor(heist)?.cut }).forEach(([id, heist]) => noteHeist(id, heist));
  },
};
