// Settings → CASH: my monthly payments, one row each. Without a day it's a mission.
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { amountFrom, kr } from './money.js';
import { FieldError, newId, onlyLive, option, words } from './settings-parts.js';
import { isLive, setMine } from './sync.js';
import { getCosts } from './wallet.js';

const MAX_COSTS = 12; // Code.gs keeps no more

const costRow = ({ id, name, amount, day }) => html`
  <div class="cost-row" data-cost="${id}">
    <input data-cost-name type="text" autocomplete="off" autocapitalize="sentences" maxlength="40" placeholder="Name" aria-label="Name" value="${name}">
    <input data-cost-amount type="text" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="kr" aria-label="Amount in kr" value="${amount}">
    <select data-cost-day aria-label="When">
      ${option('', 'I pay it', day)}
      ${Array.from({ length: 31 }, (_, i) => option(i + 1, `Day ${i + 1}`, day))}
    </select>
    <button type="button" data-remove-cost aria-label="Remove ${name || 'this one'}">${raw(icon('close', 16, 2.4))}</button>
  </div>`;

const rowsIn = (form) => [...form.querySelectorAll('[data-cost]')].map((row) => ({
  id: row.dataset.cost, name: words(row.querySelector('[data-cost-name]').value), typed: row.querySelector('[data-cost-amount]').value.trim(), day: Number(row.querySelector('[data-cost-day]').value) || null,
})).filter(({ name, typed }) => name || typed); // an empty row is nothing

// The first thing that's wrong: { id, field, text }, or null
export function costProblem(rows) {
  for (const { id, name, typed } of rows) {
    if (!name) return { id, field: 'name', text: 'Give this payment a name.' };
    if (!(amountFrom(typed) > 0)) return { id, field: 'amount', text: 'Type an amount in kroner, like 149.' };
  }
  return null;
}
// What to save, or null when nothing changed. `drawn` is what the page began with, `now` what there is by now: a payment that
// another browser added in the meantime stays. `since` is the script's: when I added it, or changed its day.
export function costChange(rows, drawn, now = drawn) {
  const plain = (list) => JSON.stringify(list.map(({ id, name, amount, day }) => [id, name, Number(amount), day || null]));
  const costs = rows.map(({ id, name, typed, day }) => ({ id, name, amount: amountFrom(typed), day, since: now.find((old) => old.id === id && (old.day || null) === day)?.since }));
  if (plain(costs) === plain(drawn)) return null;
  const all = [...costs, ...now.filter(({ id }) => !drawn.some((old) => old.id === id) && !costs.some((cost) => cost.id === id))];
  return all.length ? JSON.stringify(all) : '';
}

let drawn = [];
export const cash = {
  id: 'cash', name: 'Cash', icon: 'banknote',
  view() {
    drawn = getCosts();
    if (!isLive()) {
      return html`${onlyLive('These are the demo’s monthly payments. With your own game, you fill in yours here.')}
        <ul class="set-list">${drawn.map(({ name, amount, day }) => html`<li><b>${name}</b><span>${kr(amount)} · ${day ? `day ${day}` : 'I pay it'}</span></li>`)}</ul>`;
    }
    return html`<h2 class="set-sub">Monthly payments</h2>
      <p class="settings-hint">“I pay it” makes it a mission, due the day before payday. With a day, it comes off your cash by itself.</p>
      <div data-costs>${drawn.map(costRow)}</div>
      <button type="button" class="button" data-do="add-cost">Add a payment</button>
      <p class="settings-hint">Spendable is your Revolut and Danske balances together. Set it or correct it on the Cash screen, from the Character tab.</p>`;
  },
  status: ({ costs }) => ({ text: costs.length ? `${kr(costs.reduce((sum, cost) => sum + Number(cost.amount), 0))} a month` : '' }),
  state: (form) => (isLive() ? JSON.stringify(rowsIn(form)) : ''),
  start({ form }) {
    form.addEventListener('click', ({ target }) => {
      target.closest('[data-remove-cost]')?.closest('[data-cost]').remove();
      if (target.closest('[data-do="add-cost"]') && form.querySelectorAll('[data-cost]').length < MAX_COSTS) {
        const box = document.createElement('div');
        render(box, costRow({ id: newId(), name: '', amount: '', day: null }));
        const row = box.firstElementChild;
        form.querySelector('[data-costs]').append(row);
        row.querySelector('input').focus();
      }
      form.querySelector('[data-do="add-cost"]')?.toggleAttribute('disabled', form.querySelectorAll('[data-cost]').length >= MAX_COSTS);
    });
  },
  save(form) {
    const rows = rowsIn(form);
    const wrong = costProblem(rows);
    if (wrong) throw new FieldError(form.querySelector(`[data-cost="${wrong.id}"] [data-cost-${wrong.field}]`), wrong.text);
    const change = costChange(rows, drawn, getCosts());
    if (change !== null) setMine('costs', change);
  },
};
