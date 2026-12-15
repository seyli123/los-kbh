// The images of my character, the skyline and my name. The phone keeps them (IndexedDB), and my own script
// keeps the same files in my Google Drive, exactly as I picked them. They are never in the repo.
import { NAME_IMAGE, SKIES, STAGES } from './config.js';
import { alphaBox, cutOut } from './cutout.js';
import { fetchImage, getSettings, sendImage } from './sync.js';

const MAX_BYTES = 15 * 1024 * 1024; // Code.gs takes no more
const MAX_SIDE = 4096;  // only for what has to be converted
const CUT_SIDE = 2400;  // the cut-out on the screen. The file itself stays as it is
const CUT_VERSION = 1;  // raise it after changing cutout.js, so they are made again
const STORE = 'images';
const ALL = [...STAGES, ...SKIES, NAME_IMAGE].map(({ id }) => id);
const isCharacter = (id) => STAGES.some((stage) => stage.id === id);
// What is shown instead of the file: the character cut out, the name without its empty edge
const shownOf = (id, file) => (isCharacter(id) ? cutOutOf(file) : id === NAME_IMAGE.id ? trimmed(file) : undefined);

// id -> { file, hash, sentTo, cut, url }. file is a Blob, or null when I deleted it here. cut is
// { version, file }: the one without its background, with null when it doesn't need that. sentTo is
// the script that has it.
const images = new Map();

/* ---------- IndexedDB ---------- */

let opened = null;
function database() {
  opened ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('missions', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opened;
}
async function inStore(mode, work) {
  const transaction = (await database()).transaction(STORE, mode);
  const result = work(transaction.objectStore(STORE));
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve(result.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });
}

// Plain bytes, because WebKit can't always keep a Blob.
const pack = async (blob) => blob && { type: blob.type, bytes: await blob.arrayBuffer() };
const unpack = (saved) => saved && new Blob([saved.bytes], { type: saved.type });

// Without IndexedDB (private mode), they last until the app closes and come from the script again.
async function keep(id, image) {
  const old = images.get(id);
  if (image) {
    const shown = image.cut?.file || image.file;
    const before = old && (old.cut?.file || old.file);
    images.set(id, image);
    image.url = shown && (shown === before ? old.url : URL.createObjectURL(shown));
  } else {
    images.delete(id);
  }
  if (old?.url && old.url !== image?.url) URL.revokeObjectURL(old.url);
  try {
    const saved = image && {
      file: await pack(image.file), hash: image.hash, sentTo: image.sentTo, cut: image.cut && { version: image.cut.version, file: await pack(image.cut.file) },
    };
    if (images.get(id) !== (image || undefined)) return; // changed again meanwhile
    await inStore('readwrite', (store) => (saved ? store.put(saved, id) : store.delete(id)));
  } catch (error) { console.warn('Could not save the image on this phone', error); }
}

let isLoaded = false;
export const imagesReady = () => isLoaded;

async function load() {
  for (const id of ALL) {
    try {
      const saved = await inStore('readonly', (store) => store.get(id));
      if (!saved || images.has(id)) continue; // I can have changed it already
      // An earlier version kept them as JPEGs in base64.
      const file = 'data' in saved ? (saved.data ? toBlob(saved.data) : null) : unpack(saved.file);
      const image = { file, hash: saved.hash, sentTo: saved.sentTo, cut: saved.cut && { version: saved.cut.version, file: unpack(saved.cut.file) } };
      const shown = image.cut?.file || file;
      images.set(id, { ...image, url: shown && URL.createObjectURL(shown) });
    } catch (error) { console.warn('Could not read an image on this phone', error); }
  }
  isLoaded = true;
}
let loading = null;
export const loadImages = () => (loading ||= load());

// Makes the cut-outs and trimmed names that are missing, for images from an earlier version of the app.
// Returns true if one looks different now.
export async function cutOutImages() {
  let changed = false;
  for (const [id, image] of [...images]) {
    const cut = image.file && image.cut?.version !== CUT_VERSION && await shownOf(id, image.file);
    if (!cut) continue;
    const now = images.get(id); // a sync can have marked it as sent meanwhile
    if (now?.file !== image.file) continue;
    await keep(id, { ...now, cut });
    changed ||= Boolean(cut.file);
  }
  return changed;
}

// For <img src>, or null for the drawing
export const imageOf = (id) => images.get(id)?.url || null;

// Whether everything is in my Drive too
export const isAllSent = () => [...images.values()].every((image) => image.sentTo === getSettings()?.url);
export const hasImages = () => [...images.values()].some((image) => image.file);

export async function forgetImages() {
  await loadImages();
  for (const id of ALL) await keep(id, null);
}

/* ---------- Changing them ---------- */

export async function setImage(id, picked) {
  const file = await usable(picked);
  const cut = await shownOf(id, file);
  await keep(id, { file, hash: await hashOf(await toBase64(file)), sentTo: null, cut });
}
export const removeImage = (id) => keep(id, { file: null, hash: '', sentTo: null });

// JPEG, PNG and WebP stay exactly as they are. Anything else, such as HEIC, becomes one of those.
async function usable(picked) {
  const bytes = new Uint8Array(await picked.arrayBuffer());
  const type = typeOf(bytes);
  if (type && bytes.length <= MAX_BYTES) {
    const file = new Blob([bytes], { type });
    await decode(file); // throws when it's broken
    return file;
  }
  const picture = await decode(picked);
  for (let side = MAX_SIDE; ; side *= 0.8) {
    const canvas = draw(picture, side);
    const file = await fileFrom(canvas, type === 'image/png' || type === 'image/webp' ? 'image/png' : 'image/jpeg');
    if (file.size <= MAX_BYTES) return file;
  }
}

async function cutOutOf(file) {
  try {
    const canvas = draw(await decode(file), CUT_SIDE);
    const context = canvas.getContext('2d');
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    if (!cutOut(pixels.data, canvas.width, canvas.height)) return { version: CUT_VERSION, file: null };
    context.putImageData(pixels, 0, 0);
    return { version: CUT_VERSION, file: await fileFrom(canvas, 'image/png') };
  } catch (error) {
    console.warn('Could not cut out the character', error);
    return { version: CUT_VERSION, file: null };
  }
}

// The name without the see-through edge around it, so it can stand right above the stars. A file from
// font.gg has about 150 pixels of it on every side. The file itself stays as it is.
async function trimmed(file) {
  try {
    const canvas = draw(await decode(file), CUT_SIDE);
    const { width, height } = canvas;
    const box = alphaBox(canvas.getContext('2d').getImageData(0, 0, width, height).data, width, height);
    if (!box || (box.width === width && box.height === height)) return { version: CUT_VERSION, file: null };
    const out = document.createElement('canvas');
    out.width = box.width;
    out.height = box.height;
    out.getContext('2d').drawImage(canvas, box.left, box.top, box.width, box.height, 0, 0, box.width, box.height);
    return { version: CUT_VERSION, file: await fileFrom(out, 'image/png') };
  } catch (error) {
    console.warn('Could not trim the name', error);
    return { version: CUT_VERSION, file: null };
  }
}

async function decode(file) {
  const address = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    return picture;
  } finally {
    URL.revokeObjectURL(address);
  }
}
function draw(picture, maxSide) {
  const size = Math.min(1, maxSide / Math.max(picture.naturalWidth, picture.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.naturalWidth * size));
  canvas.height = Math.max(1, Math.round(picture.naturalHeight * size));
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const fileFrom = (canvas, type) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not make the image'))), type, 0.95);
});

/* ---------- Files as text ---------- */

// From what's in it, and not from its name
function typeOf(bytes) {
  const starts = (text, at = 0) => [...text].every((c, i) => bytes[at + i] === c.charCodeAt(0));
  if (starts('\xff\xd8\xff')) return 'image/jpeg';
  if (starts('\x89PNG\r\n\x1a\n')) return 'image/png';
  return starts('RIFF') && starts('WEBP', 8) ? 'image/webp' : null;
}

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

// null if it isn't an image
function toBlob(data) {
  let text;
  try { text = atob(data); } catch { return null; }
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  const type = typeOf(bytes);
  return type && new Blob([bytes], { type });
}

async function hashOf(data) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/* ---------- The same in every browser ---------- */

let busy = false;

// `hashes` is what the script has: { fit: "0a1b..." }. Sends what changed here, and gets what
// changed elsewhere. `drive` is false for a script from before the images were in Drive: that one
// can't take them. Returns true if an image here is different now.
export async function syncImages({ images: hashes, drive } = {}) {
  if (busy || !hashes || !drive) return false;
  busy = true;
  let changed = false;
  try {
    await loadImages();
    for (const id of ALL) {
      // One that fails waits for the next sync, and the others go on.
      try { changed = await syncOne(id, hashes[id] || '') || changed; } catch (error) { console.warn(`Could not sync the image ${id} yet`, error); }
    }
  } finally {
    busy = false;
  }
  return changed;
}

async function syncOne(id, theirs) {
  const { url } = getSettings();
  const mine = images.get(id);
  if (mine && mine.sentTo !== url) {
    if (mine.hash !== theirs) await sendImage({ stage: id, hash: mine.hash, data: mine.file ? await toBase64(mine.file) : '' });
    const now = images.get(id); // it can have been cut out, or changed, meanwhile
    if (now?.file === mine.file) await keep(id, mine.file ? { ...now, sentTo: url } : null);
    return false;
  }
  if (theirs === (mine?.hash || '')) return false;
  if (!theirs) { await keep(id, null); return true; } // deleted in another browser
  const image = await fetchImage(id);
  // Another browser can be replacing it right now. Next time, then.
  if (!image || image.hash !== theirs || await hashOf(image.data) !== theirs) return false;
  const file = toBlob(image.data);
  if (!file) return false;
  const cut = await shownOf(id, file);
  if (images.get(id) !== mine) return false; // changed here meanwhile
  await keep(id, { file, hash: theirs, sentTo: url, cut });
  return true;
}
