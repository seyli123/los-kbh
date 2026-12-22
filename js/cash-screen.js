// My real money on the screen: the number in the header, the number and the vault on the CHARACTER tab,
// the Cash screen, and the prompt for an amount. The rules are in money.js, and what moves is in effects.js.
import { addDays, dayOf } from './character.js';
import { counter, floatAmounts, showPayday, turnDial, wakeSound } from './effects.js';
import { CASH } from './config.js';
import { heistCard, paydayText } from './heist-screen.js';
import { freeSharks, sharkCards } from './shark-screen.js';
import { html, raw, render } from './html.js';
import { icon, safe } from './icons.js';
import { amountFrom, amountOf, balanceText, changesBetween, friendText, incoming, isFriend, isMinus, kr, nameOf, originalOf, outgoingIn } from './money.js';
import { isLive } from './sync.js';
import { skipButton } from './queue.js';
import { title } from './titles.js';
import { getBillAsks, getLog, getRevolut, getWallet, needsFriendScript, needsNewScript, revolutTotal } from './wallet.js';

const svg = (...args) => raw(icon(...args));
const app = document.querySelector('#app');
const screen = document.querySelector('#cash-screen');
const prompt = document.querySelector('#prompt');

export const isCashOpen = () => !screen.hidden;
export const isAsking = () => !prompt.hidden;

/* ---------- The numbers ---------- */

const NONE = '– kr';
const spendable = counter((value) => {
  for (const element of document.querySelectorAll('[data-spendable]')) element.textContent = value === null ? NONE : kr(value);
});
// In the header of the map and the missions, where the game's $ was. It always counts, because it's on the screen.
const head = counter((value) => { document.querySelector('#cash').textContent = value === null ? NONE : kr(value); });
const vault = counter((value) => {
  for (const element of document.querySelectorAll('[data-vault]')) element.textContent = value === null ? NONE : kr(value);
});

// For the row under my name. The numbers are filled in by refreshCash.
export const cashRow = () => html`
  <div class="who-cash">
    <button type="button" class="spend" data-act="cash"><span data-spendable></span></button>
    <p class="vault" aria-label="Savings"><span class="vault-icon" aria-hidden="true">${raw(safe(28, { small: true }))}</span><span data-vault></span></p>
  </div>`;

let seen = null;  // { log, vault, spendable }: what I have seen on the screen
let known = null; // the log of the last time, also when it wasn't on the screen
let landed = null; // the salary that just came in, until app.js has shown PAYDAY
export const landedSalary = () => landed;
export function celebrate() {
  const salary = landed;
  landed = null;
  showPayday(kr(salary.amount), paydayText(salary));
}
export function resetCash() {
  seen = null;
  known = null;
  landed = null;
  shownScreen = '';
}

// Call this after everything that can change my cash. What changed while it wasn't on the screen moves
// when I get there. `synced` is the time of the last sync.
export function refreshCash({ synced = null } = {}) {
  const wallet = getWallet();
  const log = getLog();
  if (!screen.hidden) renderScreen(wallet, synced);

  for (const element of document.querySelectorAll('[data-spendable], #cash')) element.classList.toggle('low', wallet.isLow);
  head.to(wallet.spendable, { jump: !seen });
  document.querySelector('#cash').setAttribute('aria-label', wallet.spendable === null ? 'Cash' : `Spendable cash: ${kr(wallet.spendable)}`);
  const button = document.querySelector('.spend[data-act]');
  button?.setAttribute('aria-label', wallet.spendable === null ? 'Set your cash' : `Spendable cash: ${kr(wallet.spendable)}`);

  if (!seen) {
    spendable.to(wallet.spendable, { jump: true });
    vault.to(wallet.vault, { jump: true });
    seen = { log, vault: wallet.vault, spendable: wallet.spendable };
    known = log;
    return;
  }
  const { salary } = changesBetween(known, log);
  // Not for one from before this browser was connected.
  if (salary && dayOf(salary.at) === dayOf(new Date())) landed = salary;
  known = log;

  const isVisible = !screen.hidden || app.dataset.tab === 'character';
  if (!isVisible) return;
  // The elements can be new ones, so first what I saw last, and then to the new number.
  spendable.to(spendable.shown, { jump: true });
  vault.to(vault.shown, { jump: true });
  spendable.to(wallet.spendable);
  vault.to(wallet.vault);
  const where = screen.hidden ? document.querySelector('#character') : screen;
  // Not for a late purchase from before I looked at my account.
  const isMoved = wallet.spendable !== seen.spendable;
  if (isMoved && seen.log.length) floatAmounts(where.querySelector('.spend'), changesBetween(seen.log, log).deltas, (n) => kr(n));
  if (wallet.vault !== seen.vault && wallet.vault !== null) turnDial(document.querySelectorAll('.vault-icon .safe'));
  seen = { log, vault: wallet.vault, spendable: wallet.spendable };
}

/* ---------- The Cash screen ---------- */

export function openCash(context) {
  screen.hidden = false;
  shownScreen = '';
  showsComing = false;
  refreshCash(context);
  screen.scrollTop = 0;
  screen.querySelector('.cash-back').focus({ preventScroll: true });
}
export function closeCash() {
  screen.hidden = true;
  screen.replaceChildren();
  shownScreen = '';
}

const date = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
function moment(at) {
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const today = dayOf(new Date());
  const day = dayOf(at);
  return `${day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : date(day)} ${time}`;
}

const doneMark = html`<span class="move-done" role="img" aria-label="Done">${svg('check', 16, 3)}</span>`;
const minus = (amount) => html`<span class="minus">−${kr(amount, { exact: true })}</span>`;
// Abroad: " · €12.50", small and muted after the kroner
export const original = (entry) => originalOf(entry) && html`<span class="original"> · ${originalOf(entry)}</span>`;

// "19:40", "yesterday" or "Sat 13 Dec"
function shortly(at) {
  const today = dayOf(new Date());
  const day = dayOf(at);
  return day === today ? new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    : day === addDays(today, -1) ? 'yesterday' : date(day);
}
const HOW = { receipt: 'Receipt email', revolut: 'Revolut match' };
// "Apple Pay match · yesterday", "Overdue · Receipt email · 08:12"
export function howCleared(entry) {
  return `${entry.late ? 'Overdue · ' : ''}${HOW[entry.via] || 'Apple Pay match'} · ${shortly(entry.at)}`;
}
// "Revolut says 96 € (≈ 718 kr) · 19:40", a line for each currency, from its last notification
const revolutLine = (b) => `Revolut says ${balanceText(b)} · ${shortly(b.at)}`;
// A payment mission from an email that finished by itself, see clearByPurchase_ and recordClears_ in Code.gs
const cleared = (entry) => html`
  <li class="move">
    <span class="move-icon">${svg('banknote', 20, 2.2)}</span>
    <div class="move-text"><h4>${entry.name}</h4><p>${entry.amount > 0 && html`${minus(entry.amount)}${original(entry)} · `}${howCleared(entry)}</p></div>
    <div class="move-side"><button type="button" class="move-quiet" data-unclear="${entry.id}" aria-label="Undo: ${entry.name}">Undo</button>${doneMark}</div>
  </li>`;

function payment(p) {
  const line = p.isAuto
    ? p.buy ? `Paid at ${p.buy.name} · ${date(dayOf(p.buy.at))}` : p.isDone ? `Taken ${date(p.due)}` : p.isSkipped ? 'Not this month' : `By itself on ${date(p.due)}`
    : p.isDone ? 'Paid' : p.isLate ? `Was due ${date(p.due)}` : `Due ${date(p.due)}`;
  return html`
    <li class="move">
      <span class="move-icon">${svg(p.isAuto ? 'repeat' : 'banknote', 20, 2.2)}</span>
      <div class="move-text"><h4>${p.name}</h4><p>${minus(p.amount)}${p.buy && original(p.buy)} · <span class="${p.isLate && 'late'}">${line}</span></p></div>
      <div class="move-side">${p.buy ? html`<button type="button" class="move-quiet" data-unbill="${p.buy.id}" aria-label="Undo: ${p.buy.name} wasn’t ${p.name}">Undo</button>${doneMark}` : p.isAuto ? p.isDone && doneMark
        : p.isDone ? html`<button type="button" class="move-quiet" data-pay="${p.id}" aria-label="Undo: ${p.name}">Undo</button>${doneMark}`
        : html`<button type="button" class="move-pill" data-pay="${p.id}" aria-label="Done: ${p.name}"><span>Done</span></button>`}</div>
    </li>`;
}

// In the list of purchases: a purchase, or "+345 kr · from Robin" with its own Undo
const bought = (entry) => (isFriend(entry) ? html`
        <li><div class="move-text"><h4><strong class="${isMinus(entry) ? 'minus' : 'plus'}">${amountOf(entry)}</strong> · ${friendText(entry)}</h4><p>${moment(entry.at)}${entry.via === 'mobilepay' && ' · MobilePay'}</p></div>
          <button type="button" class="move-quiet" data-unfriend="${entry.id}" aria-label="Undo: ${amountOf(entry)} ${friendText(entry)}">Undo</button></li>` : html`
        <li><div class="move-text"><h4>${entry.name}</h4><p>${moment(entry.at)}${entry.pays && ` · ${entry.pays} payment`}</p></div><strong><span class="minus">${amountOf(entry)}</span>${original(entry)}</strong></li>`);

// What "Free after bills" is made of, under it
let showsComing = false;
export function toggleComing(context) {
  showsComing = !showsComing;
  const hadFocus = document.activeElement?.matches('.free'); // with a keyboard: it's a new button after this
  refreshCash(context);
  if (hadFocus) screen.querySelector('.free')?.focus({ preventScroll: true });
}

let shownScreen = '';
function renderScreen(w, synced) {
  const isKnown = w.spendable !== null;
  const canEnter = w.salaryDue || w.canBeEarly || !isLive();
  const content = html`
    <div class="cash-in">
      <div class="cash-top">
        <button type="button" class="cash-back" data-act="cash-close" aria-label="Back">${svg('back', 24, 2.4)}</button>
        <h1>${title('cash', 'Cash')}</h1>
      </div>
      ${needsNewScript() && html`<p class="cash-note">Your script doesn’t know about cash yet, so this is only on this phone. Paste the newest Code.gs and deploy it as a new version.</p>`}
      ${needsFriendScript() && html`<p class="cash-note">Your script doesn’t know about money from friends yet, so that is only on this phone. Paste the newest Code.gs and deploy it as a new version.</p>`}
      <section class="cash-card">
        <h2>Spendable</h2>
        <div class="spend"><span data-spendable></span></div>
        ${w.coming.length > 0 && html`
          <button type="button" class="free" data-act="cash-free" aria-expanded="${showsComing}" aria-controls="coming"><span>Free after bills: <strong class="${w.short > 0 && 'minus'}">${kr(w.free, { exact: true })}</strong></span>${svg('back', 16, 2.6)}</button>
          <ul id="coming" class="coming" ${!showsComing && raw('hidden')}>${w.coming.map((p) => html`<li><span>${p.name} <small>${date(p.due)}</small></span>${minus(p.amount)}</li>`)}</ul>`}
        <p class="payday-line">${w.isPayday ? 'Payday today' : html`Payday ${date(w.next)} · ${days(w.daysLeft)}`}</p>
        <div class="payday-bar" aria-hidden="true"><span style="width:${Math.round(w.part * 100)}%"></span></div>
        <p class="cash-line">${!isKnown ? 'Set what is on Revolut and Danske together now. Everything you spend comes off it.'
          : w.salaryDue ? 'Enter your salary to start the new month.' : w.short > 0 ? html`<strong class="minus">${kr(w.short, { exact: true })} short before payday</strong>` : `About ${kr(w.perDay)} a day left`}</p>
        <div class="cash-buttons">
          ${canEnter && html`<button type="button" class="button ${w.salaryDue && 'primary'}" data-act="cash-salary">Enter salary</button>`}
          <button type="button" class="button ${!isKnown && 'primary'}" data-act="cash-balance">${isKnown ? 'Correct it' : 'Set your cash'}</button>
          ${isKnown && html`<button type="button" class="button" data-act="cash-friends">Friends</button>`}
        </div>
      </section>
      ${getRevolut().map((b) => html`<p class="cash-bank">${revolutLine(b)}</p>`)}
      <section class="cash-card vault-card">
        <span class="vault-icon" aria-hidden="true">${raw(safe(40))}</span>
        <div><h2>${title('vault', 'Vault', 'title-s')}</h2><strong data-vault></strong></div>
        <button type="button" class="button" data-act="cash-vault" aria-label="Update savings">Update</button>
      </section>
      ${sharkCards('cash')}${freeSharks()}
      ${heistCard()}
      ${w.latest && html`<div class="cash-last"><p>Last change: ${nameOf(w.latest)} · <span class="${isMinus(w.latest) && 'minus'}">${amountOf(w.latest)}</span>${original(w.latest)}</p><button type="button" class="move-quiet" data-act="cash-undo">Undo</button></div>`}
      <h2 class="cash-head">${title('this-months-missions', 'This month’s missions', 'title-s')}</h2>
      ${w.payments.length || w.cleared.length ? html`<ul class="moves">${w.payments.map(payment)}${w.cleared.map(cleared)}</ul>`
        : html`<p class="cash-empty">Nothing yet. ${isLive() && html`<button type="button" data-settings="cash">Add your monthly payments</button>`}</p>`}
      <div class="cash-head"><h2>${title('purchases', 'Purchases', 'title-s inline')} · live</h2><span>${synced ? `synced ${synced}` : isLive() ? 'not synced yet' : 'demo'}</span></div>
      ${w.purchases.length ? html`<ul class="moves buys">${w.purchases.slice(0, CASH.shownPurchases).map(bought)}</ul>`
        : html`<p class="cash-empty">No purchases yet. They come in with Missions Purchase and Missions Revolut.</p>`}
    </div>`;
  if (content.value === shownScreen) return;
  shownScreen = content.value;
  const { scrollTop } = screen;
  render(screen, content);
  screen.scrollTop = scrollTop;
}

/* ---------- Asking for an amount ---------- */

const QUESTIONS = {
  salary: { title: 'Did your salary land?', text: 'Enter it, and your spendable cash starts again from there.', button: 'It’s payday' },
  balance: { title: 'What’s on Revolut and Danske?', text: 'Both balances together. Your spendable cash becomes this number.', button: 'Save' },
  extra: { title: 'Add to the take', text: 'It goes from your spendable cash to the heist.', button: 'Add it', note: 'What is it from? (optional)' },
  take: { title: 'What’s the take now?', text: 'The take becomes exactly this. Next, you choose what happens to your spendable cash.', button: 'Save' },
  cut: { title: 'Fund the heist', text: 'This payday’s cut. It goes from your spendable cash to the heist.', button: 'Fund it' },
  hit: { title: 'Hit him', text: 'What did you pay him? It comes off your spendable cash, and off what you owe.', button: 'Hit him' },
  promise: { title: 'How hard?', text: 'What you will pay him this payday. It only counts once you have paid it.', button: 'Plan the hit' },
  owed: { title: 'What do you owe now?', text: 'His health becomes this. Your cash stays the same.', button: 'Save' },
  got: { title: 'Got money', text: 'From a friend. It goes onto your spendable cash.', button: 'Add it', note: 'Who from? (optional)' },
  sent: { title: 'Sent money', text: 'To a friend. It comes off your spendable cash.', button: 'Take it off', note: 'Who to? (optional)' },
  vault: { title: 'Update savings', text: 'How much is in your vault now?', button: 'Lock it' },
};

// "Was this your Bike payment?" for each purchase that can be one, see getBillAsks. `answered` gets the purchase's id and the
// payment's, or "no". Closing one asks it again the next time I open the app.
export async function askBills(asks, { canSkip = false, answered }) {
  for (const { buy } of asks) {
    const bills = getBillAsks().find((ask) => ask.buy.id === buy.id)?.bills; // the answer before this one can have settled it
    if (!bills) continue;
    const isFailed = bills.every((b) => b.id.startsWith('mail-')); // failed payments from my email: nothing counts twice then
    const isHit = bills.every((b) => /^(inst|hit|money)-/.test(b.id)); // on a loan shark, that I also logged by hand
    const bill = await askChoice({
      title: isHit ? `Was this your payment to ${bills[0].name}?` : `Was this your ${bills.map((b) => b.name).join(' or ')} payment?`,
      text: [buy.name, amountOf(buy).replace('−', ''), originalOf(buy), date(dayOf(buy.at))].filter(Boolean).join(' · '),
      buttons: [...bills.map((b) => ({ label: bills.length > 1 ? `Yes, ${b.name}` : isFailed ? 'Yes' : 'Yes, count it once', value: b.id })), { label: isFailed ? 'No' : 'No, count both', value: 'no' }],
      canSkip,
    });
    if (bill === SKIPPED) return;
    if (bill) answered(buy.id, bill);
  }
}

// "Hit Bluefin with 800 kr?" on payday. Resolves to the amount, 0 for "Not this month", or null when I close it, and then it asks again
// the next time I open the app.
export async function askPaydayHit({ name, amount, canSkip = false }) {
  const choice = await askChoice({
    title: `Hit ${name} with ${kr(amount, { exact: true })}?`, text: 'It’s payday. The hit counts once you have paid it, within 3 days.',
    buttons: [{ label: 'Yes', value: amount }, { label: 'Another amount', value: 'other' }, { label: 'Not this month', value: 0 }], canSkip,
  });
  return choice === 'other' ? askAmount('promise', { value: amount }) : choice;
}

// "Take 140 kr off your cash?" for each mission about paying a friend that I finished. `asks` is [[mission id, { amount, title }]],
// and `answered` gets the id and whether it still has to come off. Closing one asks it again the next time I open the app.
export async function askFriends(asks, answered) {
  for (const [id, { amount, title: mission }] of asks) {
    const choice = await askChoice({
      title: `Take ${kr(amount, { exact: true })} off your cash?`, text: mission,
      buttons: [{ label: 'Yes', value: 'take' }, { label: 'Already done', value: 'done' }],
    });
    if (choice) answered(id, choice === 'take');
  }
}

// Two or more buttons, the first one is the main one: { title, text, buttons: [{ label, value }] }. Resolves to the value, or null
// when I close it.
export function askChoice({ title: question, text, buttons, canSkip = false }) {
  closePrompt();
  render(prompt, html`
    <div class="prompt-in">
      <h2 id="prompt-title">${question}</h2>
      <p>${text}</p>
      ${buttons.map(({ label }, i) => html`<button type="button" class="button ${i === 0 && 'primary'}" data-choice="${i}">${label}</button>`)}
      ${canSkip && skipButton}
    </div>`);
  prompt.hidden = false;
  const all = [...prompt.querySelectorAll('[data-choice]')];
  for (const button of all) button.addEventListener('click', () => closePrompt(buttons[Number(button.dataset.choice)].value));
  all[0].focus({ preventScroll: true });
  return new Promise((resolve) => { answer = resolve; });
}

// Resolves to the number, null when I close it, or SKIPPED. `value` is there to begin with. One with a note resolves to { amount, note }.
const MORE_THAN_0 = ['salary', 'extra', 'cut', 'got', 'sent', 'hit', 'promise'];
let answer = null;
export const SKIPPED = Symbol('skipped'); // SKIP ALL, so it can be asked again
export function askAmount(kind, { focus = true, value = null, canSkip = false } = {}) {
  closePrompt();
  const { title, text, button, note } = QUESTIONS[kind];
  const offer = kind === 'balance' ? revolutTotal() : null;
  const isLate = kind === 'salary' && getWallet().salaryDue; // it counts from payday, with everything since
  const spent = isLate ? spentSince(getWallet().last) : 0;
  const got = isLate ? gotSince(getWallet().last) : 0;
  render(prompt, html`
    <form class="prompt-in" novalidate>
      <h2 id="prompt-title">${title}</h2>
      <p>${text}${spent > 0 && ` The ${kr(spent)} you spent since payday comes off it.`}${got > 0 && ` The ${kr(got)} you got from friends since then goes on top.`}</p>
      <label><span>Amount in kr</span><input name="amount" type="text" inputmode="decimal" autocomplete="off" maxlength="14" placeholder="0" value="${value ?? ''}" aria-describedby="prompt-problem"></label>
      ${note && html`<label class="prompt-note"><span>${note}</span><input name="note" type="text" autocomplete="off" autocapitalize="sentences" maxlength="70"></label>`}
      ${offer && html`<button type="button" class="button" data-offer>Fill in Revolut’s ${kr(offer.amount, { exact: true })}</button>
      <p>${offer.parts.map(balanceText).join(' + ')}. Add what’s on Danske to it.</p>`}
      <p class="settings-problem" id="prompt-problem" role="alert"></p>
      <button class="button primary">${button}</button>
      <button type="button" class="button quiet" data-act="prompt-close">Not now</button>
      ${canSkip && skipButton}
    </form>`);
  prompt.hidden = false;
  const form = prompt.querySelector('form');
  if (focus) form.amount.focus();
  form.querySelector('[data-offer]')?.addEventListener('click', () => { form.amount.value = String(offer.amount); form.amount.focus(); });
  return new Promise((resolve) => {
    answer = resolve;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const amount = amountFrom(form.amount.value);
      if (amount === null || (MORE_THAN_0.includes(kind) && !amount)) {
        form.querySelector('.settings-problem').textContent = 'Type an amount, like 12,500.';
        return;
      }
      if (kind === 'salary') wakeSound();
      form.amount.blur(); // the keyboard goes first
      closePrompt(note ? { amount, note: form.note.value.trim().replace(/\s+/g, ' ') } : amount);
    });
  });
}
export function closePrompt(amount = null) {
  prompt.hidden = true;
  prompt.replaceChildren();
  answer?.(amount);
  answer = null;
}
const gotSince = (day) => getLog().reduce((sum, entry) => sum + (dayOf(entry.at) >= day ? incoming(entry) : 0), 0);
const spentSince = (day) => getLog().reduce((sum, entry) => sum + outgoingIn(entry, (at) => dayOf(at) >= day), 0);
