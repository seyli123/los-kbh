// Settings → RADIO: my Spotify, and which playlists are the stations of the wheel. Everything here is saved at once.
import { fold } from './abroad.js';
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { MOST_STATIONS, addStation, forgetRadio, getStations, moveDown, moveTo, moveUp, removeStation, renameStation, setStations, startRadio, swapStation } from './radio.js';
import { count } from './settings-parts.js';
import { clientId, getPlaylists, isClientId, isConnected, startLogin } from './spotify.js';

const svg = (...args) => raw(icon(...args));
let playlists = null; // mine, once asked in this session. false: that didn't work
const cover = (image) => (image ? html`<img src="${image}" alt="" referrerpolicy="no-referrer" loading="lazy">` : html`<span class="cover-none"></span>`);

const stationRow = (station, i) => html`<li class="station-row" data-station="${station.id}">
  <div class="station-in">
    <b class="station-number" aria-hidden="true">${i + 1}</b>${cover(station.image)}
    <input type="text" data-station-name="${station.id}" maxlength="30" autocomplete="off" spellcheck="false" enterkeyhint="done"
           aria-label="Station ${i + 1}, the name for ${station.playlist}" value="${station.name}">
    <button type="button" class="hear-only" data-move="up" aria-label="Move ${station.name} up">↑</button>
    <button type="button" class="hear-only" data-move="down" aria-label="Move ${station.name} down">↓</button>
    <button type="button" class="hear-only" data-station-remove aria-label="Remove ${station.name}">Remove</button>
    <span class="station-grip" data-grip aria-hidden="true">${svg('grip', 22, 2.2)}</span>
    <button type="button" class="station-remove" data-station-remove tabindex="-1" aria-hidden="true">Remove</button>
  </div>
</li>`;
const stationRows = () => { const list = getStations(); return list.length ? list.map(stationRow) : html`<li class="settings-hint">No stations yet. Pick one below.</li>`; };

// The playlists that aren't a station yet, with what I typed anywhere in their name
export function playlistsFor(all, stations, typed) {
  const wanted = fold(typed).split(' ').filter(Boolean);
  return all.filter((p) => !stations.some((s) => s.id === p.id) && wanted.every((word) => fold(p.name).includes(word)));
}
function playlistRows(typed) {
  if (playlists === null) return html`<li class="settings-hint">Loading your playlists…</li>`;
  if (playlists === false) return html`<li class="settings-hint">Your playlists didn’t load. Go back and open this page again.</li>`;
  const found = playlistsFor(playlists, getStations(), typed);
  if (!found.length) return html`<li class="settings-hint">${typed.trim() ? 'No playlist with that name.' : 'No other playlists.'}</li>`;
  const verb = getStations().length >= MOST_STATIONS ? 'Swap' : 'Add';
  return found.map((p) => html`<li><button type="button" class="playlist-row" data-playlist="${p.id}" aria-label="${verb} ${p.name}">${cover(p.image)}<span>${p.name}</span><b>${verb}</b></button></li>`);
}

export const radio = {
  id: 'radio', name: 'Radio', icon: 'radio',
  view: () => (!isConnected() ? html`
    <label>Spotify Client ID
      <input name="spotifyClient" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="32 letters and numbers" value="${clientId()}">
      <span class="settings-hint">From your app at developer.spotify.com, see SETUP.md. Saved on this phone only.</span>
    </label>
    <button type="button" class="button primary" data-do="spotify-connect">Connect Spotify</button>` : html`
    <h2 class="set-sub">Your stations</h2>
    <p class="settings-hint">Drag to move · tap to rename · swipe to remove</p>
    <ol class="station-list" data-stations>${stationRows()}</ol>
    <p class="hear-only" data-moved role="status"></p>
    <h2 class="set-sub">Swap one in</h2>
    <input type="search" data-playlist-search autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="Search your playlists" aria-label="Search your playlists">
    <ul class="playlist-list" data-playlists>${playlistRows('')}</ul>
    <button type="button" class="button quiet" data-do="spotify-disconnect">Disconnect Spotify</button>`),
  status: ({ spotify, stations }) => (spotify === 'connected' ? { text: `${stations} of ${MOST_STATIONS}` } : { text: spotify === 'reconnect' ? 'Connect again' : 'Not connected', isWrong: true }),
  drawn(form) {
    fitNames(form);
    document.fonts?.ready.then(() => fitNames(form));
    if (!isConnected() || playlists) return;
    playlists = null;
    getPlaylists().then((list) => { playlists = list; }, (error) => { console.warn('Playlists', error.code || error); playlists = false; })
      .then(() => { if (form.isConnected) drawPlaylists(form); });
  },
  start({ form, says, problem, refresh, ask }) {
    const draw = () => { render(form.querySelector('[data-stations]'), html`${stationRows()}`); fitNames(form); drawPlaylists(form); refresh(); };
    const change = (work) => { setStations(work(getStations())); draw(); startRadio(); says('Saved'); };
    const undo = undoBar(form, change);
    const remove = (id) => {
      const at = getStations().findIndex((s) => s.id === id);
      const station = getStations()[at];
      change((list) => removeStation(list, id));
      undo.offer(station, at);
    };
    const say = (id) => { const list = getStations(); const i = list.findIndex((s) => s.id === id); form.querySelector('[data-moved]').textContent = `${list[i].name} is number ${i + 1}`; };

    form.addEventListener('click', async (event) => {
      const { target } = event;
      const action = target.closest('[data-do]')?.dataset.do;
      if (action === 'spotify-connect') {
        const id = form.elements.spotifyClient.value;
        if (!isClientId(id)) { problem('That isn’t a Client ID. Copy it from your app at developer.spotify.com: 32 letters and numbers.'); return; }
        startLogin(id).catch(() => problem('This browser can’t connect to Spotify.'));
      }
      if (action === 'spotify-disconnect') { undo.forget(); forgetRadio(); playlists = null; render(form, radio.view()); refresh(); return; }
      const station = target.closest('[data-station]')?.dataset.station;
      const move = target.closest('[data-move]')?.dataset.move;
      if (move) { // for VoiceOver and a keyboard
        change((list) => (move === 'up' ? moveUp : moveDown)(list, station));
        form.querySelector(`[data-station="${CSS.escape(station)}"] [data-move="${move}"]`).focus({ preventScroll: true });
        say(station);
      }
      if (target.closest('[data-station-remove]')) {
        remove(station);
        if (event.target.closest('.hear-only')) undo.focus(); // the button I was on is gone
      }
      const picked = target.closest('[data-playlist]')?.dataset.playlist;
      const playlist = picked && playlists.find((p) => p.id === picked);
      if (!playlist) return;
      const stations = getStations();
      if (stations.length < MOST_STATIONS) { undo.forget(); change((list) => addStation(list, playlist)); return; }
      const out = await ask({
        title: 'Which one goes?', text: `${playlist.name} takes its place.`,
        buttons: [...stations.map((s, i) => ({ value: s.id, view: html`<b>${i + 1}</b>${cover(s.image)}<span>${s.name}</span>` })), { label: 'Cancel', value: null, isQuiet: true }],
      });
      if (out) { undo.forget(); change((list) => swapStation(list, out, playlist)); }
    });
    form.addEventListener('input', ({ target }) => {
      if (target.dataset.stationName) { setStations(renameStation(getStations(), target.dataset.stationName, target.value)); says('Saved'); } // as I type
      if ('playlistSearch' in target.dataset) drawPlaylists(form);
    });
    // Emptied, it's the playlist's name again.
    form.addEventListener('focusout', ({ target }) => {
      const id = target.dataset?.stationName;
      if (!id) return;
      target.value = getStations().find((s) => s.id === id)?.name ?? target.value;
      fitNames(form);
    });
    // Full size before the field gets the focus, because iOS zooms in on one under 16px.
    for (const type of ['mousedown', 'focusin']) form.addEventListener(type, ({ target }) => { if (target.dataset?.stationName) target.style.fontSize = ''; });
    form.addEventListener('submit', () => document.activeElement?.blur());
    dragStations(form, (id, to) => change((list) => moveTo(list, id, to)));
    swipeStations(form);
    return undo.forget;
  },
};
function drawPlaylists(form) {
  const list = form.querySelector('[data-playlists]');
  if (list) render(list, html`${playlistRows(form.querySelector('[data-playlist-search]').value)}`);
}

/* ---------- Names, and Undo ---------- */

const NAME_SIZE = 17; // px, as in style.css
const SMALLEST = 13;
// A long name gets smaller before it's cut off.
function fitNames(form) {
  const ruler = document.createElement('canvas').getContext('2d');
  for (const input of form.querySelectorAll('[data-station-name]')) {
    if (input === document.activeElement) continue;
    input.style.fontSize = '';
    const style = getComputedStyle(input);
    ruler.font = `${NAME_SIZE}px ${style.fontFamily}`;
    const text = input.value.toUpperCase();
    const wide = ruler.measureText(text).width + 0.04 * NAME_SIZE * text.length; // the letter-spacing
    const room = input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2;
    if (room > 0 && wide > room) input.style.fontSize = `${Math.max(SMALLEST, Math.floor((NAME_SIZE * room * 2) / wide) / 2)}px`;
  }
}

const UNDO_FOR = 5000; // ms
// "Removed … Undo" at the bottom of the page: { offer(station, at), forget(), focus() }
function undoBar(form, change) {
  let bar = null;
  let timer = 0;
  const forget = () => { clearTimeout(timer); bar?.remove(); bar = null; };
  const offer = (station, at) => {
    forget();
    bar = document.createElement('div');
    bar.className = 'set-undo';
    bar.setAttribute('role', 'status');
    render(bar, html`<p>Removed ${station.name}</p><button type="button">Undo</button>`);
    bar.querySelector('button').addEventListener('click', () => {
      forget();
      change((list) => (list.length < MOST_STATIONS && !list.some((s) => s.id === station.id) ? moveTo([...list, station], station.id, at) : list));
    });
    form.closest('.set-page').append(bar);
    timer = setTimeout(forget, UNDO_FOR);
  };
  return { offer, forget, focus: () => bar?.querySelector('button').focus({ preventScroll: true }) };
}

/* ---------- Dragging one by its handle ---------- */

const EDGE = 60; // px from the edge of the page, where it scrolls along
function dragStations(form, drop) {
  let drag = null; // { row, rows, scroller, from, to, high, y, top, start, pointer }
  const place = () => {
    const by = drag.y - drag.start + drag.scroller.scrollTop - drag.top;
    drag.to = Math.max(0, Math.min(drag.rows.length - 1, drag.from + Math.round(by / drag.high)));
    drag.rows.forEach((row, i) => {
      const aside = i > drag.from && i <= drag.to ? -1 : i < drag.from && i >= drag.to ? 1 : 0;
      row.style.transform = row === drag.row ? `translateY(${by}px)` : aside ? `translateY(${aside * drag.high}px)` : '';
    });
  };
  const scroll = () => {
    if (!drag) return;
    const { top, bottom } = drag.scroller.getBoundingClientRect();
    const by = drag.y < top + EDGE ? -7 : drag.y > bottom - EDGE ? 7 : 0;
    // Not past the list itself: below it are the playlists.
    const list = form.querySelector('[data-stations]').getBoundingClientRect();
    if ((by < 0 && list.top < top + EDGE) || (by > 0 && list.bottom > bottom - EDGE)) { drag.scroller.scrollTop += by; place(); }
    requestAnimationFrame(scroll);
  };
  form.addEventListener('pointerdown', (event) => {
    const row = event.target.closest('[data-grip]')?.closest('[data-station]');
    if (!row || drag) return;
    event.preventDefault();
    document.activeElement?.blur();
    const rows = [...form.querySelectorAll('[data-station]')];
    const scroller = form.closest('.set-scroll');
    drag = { row, rows, scroller, from: rows.indexOf(row), to: rows.indexOf(row), high: row.offsetHeight, y: event.clientY, start: event.clientY, top: scroller.scrollTop, pointer: event.pointerId };
    form.setPointerCapture(event.pointerId); // the row is drawn again after it
    row.classList.add('dragged');
    row.parentElement.classList.add('dragging');
    requestAnimationFrame(scroll);
  });
  form.addEventListener('pointermove', (event) => { if (drag?.pointer === event.pointerId) { drag.y = event.clientY; place(); } });
  const end = (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const { row, rows, from, to } = drag;
    drag = null;
    for (const one of rows) one.style.transform = '';
    row.classList.remove('dragged');
    row.parentElement?.classList.remove('dragging');
    if (event.type === 'pointerup' && from !== to) drop(row.dataset.station, to);
  };
  form.addEventListener('pointerup', end);
  form.addEventListener('pointercancel', end);
}

/* ---------- Swiping one to the left, which shows "Remove" ---------- */

const SLOP = 10;
const REMOVE = 92; // px, the width of the button, as in style.css
function swipeStations(form) {
  let from = null;
  const shut = (except) => { for (const row of form.querySelectorAll('.station-row.open')) if (row !== except) row.classList.remove('open'); };
  form.addEventListener('touchstart', (event) => {
    const row = event.target.closest('[data-station]');
    shut(row);
    const { clientX: x, clientY: y } = event.touches[0];
    from = !row || event.touches.length > 1 || event.target.closest('[data-grip], .station-remove') ? null
      : { row, x, y, at: row.classList.contains('open') ? -REMOVE : 0, to: 0, isMoving: false };
  }, { passive: true });
  form.addEventListener('touchmove', (event) => {
    if (!from) return;
    const { clientX, clientY } = event.touches[0];
    const by = clientX - from.x;
    if (!from.isMoving) {
      const side = from.at ? Math.abs(by) : -by; // a closed one only goes left
      if ((!from.at && by > SLOP) || Math.abs(clientY - from.y) > Math.max(SLOP, side) || !event.cancelable) { from = null; return; }
      if (side < SLOP) return;
      from.isMoving = true;
      from.row.classList.add('swiping');
    }
    if (event.cancelable) event.preventDefault(); // also: no tap
    from.to = Math.max(-REMOVE, Math.min(0, from.at + by));
    from.row.firstElementChild.style.transform = `translateX(${from.to}px)`;
  }, { passive: false });
  const end = (event) => {
    if (from?.isMoving) {
      from.row.classList.remove('swiping');
      from.row.firstElementChild.style.transform = '';
      from.row.classList.toggle('open', from.to < -REMOVE / 2);
    } else if (from?.at && event.type === 'touchend') { // a tap on an open one only closes it
      event.preventDefault();
      from.row.classList.remove('open');
    }
    from = null;
  };
  form.addEventListener('touchend', end);
  form.addEventListener('touchcancel', end);
}
