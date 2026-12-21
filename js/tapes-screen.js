// Night tapes: the moments with noise of one night, as CCTV tapes. Play, share as a file, delete. They come from
// IndexedDB (night-db.js) and are played from a blob: address, which the policy in index.html allows (media-src).
import { html, raw, render } from './html.js';
import { icon } from './icons.js';
import { allNights, clipsOf, deleteClip, deleteNight } from './night-db.js';
import { bars, clockOf, getChoices, lengthText, spanText } from './safehouse.js';
import { sunset } from './sunset.js';
import { quiet, useSession } from './tones.js';

const box = document.querySelector('#tapes');
const svg = (...args) => raw(icon(...args));
const filled = (path, size) => raw(`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${path}</svg>`);
const PLAY = '<path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z"/>';
const PAUSE = '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>';
const BARS = 28;

let shown = null;  // { night, clips, nights }
let player = null; // { id, audio, url }
let armed = { key: null, at: 0 }; // a delete that waits for its second tap

export const isTapesOpen = () => !box.hidden;

// The night with this id, or the newest. False when there is none.
export async function openTapes(nightId = null) {
  let nights;
  try { nights = (await allNights()).filter((night) => night.status === 'done'); } catch { return false; }
  const night = nights.find((n) => n.id === nightId) || nights[0];
  if (!night) return false;
  shown = { night, nights, clips: await clipsOf(night.id) };
  draw();
  box.hidden = false;
  box.scrollTop = 0;
  box.focus({ preventScroll: true });
  box.parentElement.scrollTop = 0; // #app never scrolls, but a tap on a button at the bottom can make it
  return true;
}

export function closeTapes() {
  if (box.hidden) return;
  stop();
  box.hidden = true;
  box.parentElement.scrollTop = 0;
  box.replaceChildren();
  shown = null;
}

const tape = (clip) => html`<li class="tape" data-tape="${clip.id}">
  <div class="tape-top"><span class="tape-cam"><i></i>CAM 01</span><span>${clockOf(clip.at)} · ${lengthText(clip.length)}</span></div>
  <div class="tape-body">
    <button type="button" class="tape-play" data-tp-play="${clip.id}" aria-label="Play the tape of ${clockOf(clip.at)}">${filled(PLAY, 20)}</button>
    <div class="tape-wave" aria-hidden="true">${bars(clip.levels, BARS).map((h) => html`<i style="--h:${h.toFixed(2)}"></i>`)}</div>
    <button type="button" class="tape-icon" data-tp-share="${clip.id}" aria-label="Share the tape of ${clockOf(clip.at)}">${svg('share', 20, 2)}</button>
    <button type="button" class="tape-icon" data-tp-delete="${clip.id}" aria-label="Delete the tape of ${clockOf(clip.at)}">${svg('trash', 19, 2)}</button>
  </div>
</li>`;

function draw() {
  const { night, clips, nights } = shown;
  const others = nights.filter((n) => n.id !== night.id);
  const count = `${clips.length} ${clips.length === 1 ? 'tape' : 'tapes'}`;
  render(box, html`
    <div class="tp-scene">${sunset('tapes', { className: 'tp-sky', height: 190, sun: 60, ground: '#0d0a14', palette: 'vice', rise: 34, palms: true })}</div>
    <div class="tp-in">
      <div class="sh-top">
        <button type="button" class="sh-back" data-tp="close" aria-label="Back">${svg('back', 26, 2.8)}</button>
        <h2 id="tapes-title" class="sh-title">Night tapes</h2>
      </div>
      <p class="tp-span">${spanText(night)} · ${count}</p>
      ${clips.length ? html`<ul class="tp-list">${clips.map(tape)}</ul>` : html`<p class="tp-empty">No tapes this night. Nothing was loud enough to keep.</p>`}
      <p class="tp-note">Only the moments with noise are saved, plus a few seconds before each. Tapes stay on this phone for ${getChoices().keepDays} days.</p>
      <button type="button" class="tp-delete" data-tp="delete-night">Delete this night</button>
      ${others.length > 0 && html`<h3 class="tp-others">Earlier nights</h3>
        <ul class="tp-nights">${others.map((n) => html`<li><button type="button" data-tp-night="${n.id}"><span>${spanText(n)}</span><span>${n.sounds} ${n.sounds === 1 ? 'tape' : 'tapes'}</span></button></li>`)}</ul>`}
    </div>`);
}

/* ---------- Playing ---------- */

function play(id) {
  if (player?.id === id) {
    if (player.audio.paused) { useSession('playback'); player.audio.play().catch(() => {}); } else player.audio.pause();
    return;
  }
  stop();
  const clip = shown.clips.find((c) => c.id === id);
  if (!clip) return;
  const url = URL.createObjectURL(new Blob([clip.bytes], { type: clip.mime }));
  const audio = new Audio();
  audio.dataset.tape = id;
  audio.src = url;
  box.append(audio); // so tones.js can see that a tape is playing
  player = { id, audio, url };
  const row = () => box.querySelector(`[data-tape="${id}"]`);
  // The row can be gone by the time the event comes: the screen closed, or the tape was deleted
  const show = (mark) => { const button = row()?.querySelector('.tape-play'); if (button) render(button, filled(mark, 20)); };
  audio.addEventListener('play', () => { delete audio.dataset.paused; row()?.classList.add('playing'); show(PAUSE); });
  audio.addEventListener('pause', () => { audio.dataset.paused = ''; show(PLAY); quiet(); });
  audio.addEventListener('timeupdate', () => fill(row(), audio.duration ? audio.currentTime / audio.duration : (audio.currentTime * 1000) / clip.length));
  audio.addEventListener('ended', stop);
  useSession('playback');
  audio.play().catch(() => stop());
}

// The waveform turns pink as it plays
function fill(row, part) {
  if (!row) return;
  const done = Math.round(Math.min(1, part || 0) * BARS);
  row.querySelectorAll('.tape-wave i').forEach((bar, i) => bar.classList.toggle('on', i < done));
}

function stop() {
  if (!player) return;
  const { audio, url, id } = player;
  player = null;
  audio.pause();
  audio.remove();
  URL.revokeObjectURL(url);
  const row = box.querySelector(`[data-tape="${id}"]`);
  if (row) { row.classList.remove('playing'); fill(row, 0); render(row.querySelector('.tape-play'), filled(PLAY, 20)); }
  quiet();
}

/* ---------- Sharing and deleting ---------- */

async function share(id) {
  const clip = shown.clips.find((c) => c.id === id);
  if (!clip) return;
  const type = clip.mime.split(';')[0];
  const at = new Date(clip.at);
  const pad = (n) => String(n).padStart(2, '0');
  const name = `safehouse-${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}.${/mp4/.test(type) ? 'm4a' : /webm/.test(type) ? 'webm' : 'audio'}`;
  const file = new File([clip.bytes], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if (error.name === 'AbortError') return; }
  }
  // Without sharing: a download
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// The first tap asks, the second within 3 seconds does it
function confirmed(key, button, asking) {
  if (armed.key === key && performance.now() - armed.at < 3000) { armed = { key: null, at: 0 }; return true; }
  armed = { key, at: performance.now() };
  const before = button.getAttribute('aria-label') || '';
  button.classList.add('armed');
  button.setAttribute('aria-label', asking);
  if (button.classList.contains('tp-delete')) button.textContent = asking;
  setTimeout(() => {
    if (!button.isConnected || armed.key !== key) return;
    button.classList.remove('armed');
    if (before) button.setAttribute('aria-label', before); else button.removeAttribute('aria-label');
    if (button.classList.contains('tp-delete')) button.textContent = 'Delete this night';
  }, 3000);
  return false;
}

async function removeTape(id, button) {
  if (!confirmed(`tape ${id}`, button, 'Tap again to delete this tape')) return;
  if (player?.id === id) stop();
  await deleteClip(id);
  shown.clips = shown.clips.filter((c) => c.id !== id);
  draw();
}

async function removeNight(button) {
  if (!confirmed('night', button, 'Tap again: its tapes go, its hours stay')) return;
  stop();
  await deleteNight(shown.night.id);
  if (!await openTapes()) closeTapes();
}

box.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  const { tp, tpPlay, tpShare, tpDelete, tpNight } = button.dataset;
  if (tp === 'close') closeTapes();
  else if (tp === 'delete-night') removeNight(button);
  else if (tpPlay) play(tpPlay);
  else if (tpShare) share(tpShare);
  else if (tpDelete) removeTape(tpDelete, button);
  else if (tpNight) { stop(); openTapes(tpNight); }
});
box.addEventListener('keydown', (event) => { if (event.key === 'Escape') { event.stopPropagation(); closeTapes(); } });
// A tape stops when I leave the app, like everything else
document.addEventListener('visibilitychange', () => { if (document.hidden) player?.audio.pause(); });
