// The images of my character. They are on this phone (IndexedDB) and in my own script, and never
// in the repo. An image is made small enough for the script right away, so all browsers show the
// same one.
import { STAGES } from './config.js';
import { fetchImage, getSettings, sendImage } from './sync.js';

const MAX = { width: 720, height: 1080 };
const MAX_LENGTH = 90000; // characters in base64. Code.gs takes 92000
const BACKGROUND = '#0d0a14'; // for see-through images, because a JPEG can't be
const STORE = 'images';

// { stage: { hash, data, sentTo } }. No data: deleted here. sentTo is the script that has it.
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

// Without IndexedDB (private mode), they last until the app closes and come from the script again.
async function keep(stage, image) {
  if (image) images.set(stage, image); else images.delete(stage);
  try {
    await inStore('readwrite', (store) => (image ? store.put(image, stage) : store.delete(stage)));
  } catch (error) { console.warn('Could not save the image on this phone', error); }
}

export async function loadImages() {
  try {
    for (const { id } of STAGES) {
      const image = await inStore('readonly', (store) => store.get(id));
      if (image) images.set(id, image);
    }
  } catch (error) { console.warn('Could not read the images on this phone', error); }
}

// For <img src>, or null for the silhouette
export function imageOf(stage) {
  const data = images.get(stage)?.data;
  return data ? `data:image/jpeg;base64,${data}` : null;
}

export async function forgetImages() {
  for (const { id } of STAGES) await keep(id, null);
}

/* ---------- Changing them ---------- */

export async function setImage(stage, file) {
  const data = await shrink(file);
  await keep(stage, { data, hash: await hashOf(data), sentTo: null });
}
export const removeImage = (stage) => keep(stage, { data: '', hash: '', sentTo: null });

async function hashOf(data) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)].slice(0, 8).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Cuts it to 2:3 from the middle, and lowers the quality, and then the size, until it fits.
async function shrink(file) {
  const address = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const ratio = MAX.width / MAX.height;
    const width = Math.min(picture.naturalWidth, picture.naturalHeight * ratio);
    const height = width / ratio;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (let size = Math.min(1, MAX.width / width); ; size *= 0.8) {
      canvas.width = Math.round(width * size);
      canvas.height = Math.round(height * size);
      context.fillStyle = BACKGROUND;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, (picture.naturalWidth - width) / 2, (picture.naturalHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.78, 0.7, 0.62, 0.54]) {
        const data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        if (data.length <= MAX_LENGTH) return data;
      }
    }
  } finally {
    URL.revokeObjectURL(address);
  }
}

/* ---------- The same in every browser ---------- */

let busy = false;

// `hashes` is what the script has: { fit: "0a1b..." }. Sends what changed here, and gets what
// changed elsewhere. Returns true if an image here is different now.
export async function syncImages(hashes) {
  if (busy || !hashes) return false; // an older script doesn't have images
  busy = true;
  let changed = false;
  const { url } = getSettings();
  try {
    for (const { id: stage } of STAGES) {
      const mine = images.get(stage);
      const theirs = hashes[stage];
      const isSent = !mine || mine.sentTo === url;
      if (!isSent && mine.hash !== (theirs || '')) {
        await sendImage({ stage, hash: mine.hash, data: mine.data });
        if (images.get(stage) === mine) await keep(stage, mine.data ? { ...mine, sentTo: url } : null);
      } else if (!isSent) {
        await keep(stage, mine.data ? { ...mine, sentTo: url } : null);
      } else if (theirs && theirs !== mine?.hash) {
        const image = await fetchImage(stage);
        // Half an image can come back while another browser is replacing it. Next time, then.
        if (!image || !/^\/9j\/[\w+/]+=*$/.test(image.data) || await hashOf(image.data) !== image.hash) continue;
        if (images.get(stage) !== mine) continue; // changed here meanwhile
        await keep(stage, { data: image.data, hash: image.hash, sentTo: url });
        changed = true;
      } else if (!theirs && mine) {
        await keep(stage, null); // deleted in another browser
        changed = true;
      }
    }
  } finally {
    busy = false;
  }
  return changed;
}
