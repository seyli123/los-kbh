// From an address to a spot on the map. The phone asks Photon first, then Nominatim;
// both use OpenStreetMap data. Only the address is sent, and answers are remembered. On a trip it's looked up around the
// trip's city (abroad.js), and remembered for that city, so an old "not found" from Denmark doesn't count there.
import { bestAbroad, cityFrom, cityFromPhoton, partsAbroad, plan } from './abroad.js';
import { AREAS, LOOKUP } from './config.js';
import { read, remove, write } from './storage.js';

const PLACES_KEY = 'missions.places.v1';
const RULES_KEY = 'missions.placesRules.v1';
const RULES = 2; // raise it when the rules for a trip find more: what wasn't found with the old ones is asked again
const DAY = 86400000;

/* ---------- Remembered places ---------- */

// What everything here calls an address: the text itself, and on a trip with its city after it. No address has a new line in it.
export const placeKey = (address, city = null) => (address && city ? `${address}\n${city}` : address || null);
const keyOf = (address) => address.toLowerCase();
const isKnown = (spot) => Boolean(spot) && (Number.isFinite(spot.lat) || spot.retryAt > Date.now());

// { lat, lng, area } or null
export function findPlace(address) {
  const spot = read(PLACES_KEY)?.[keyOf(address)];
  return Number.isFinite(spot?.lat) ? spot : null;
}

function remember(address, spot) {
  const { [keyOf(address)]: old, ...places } = read(PLACES_KEY) || {};
  const all = [...Object.entries(places), [keyOf(address), spot]]; // newest last
  write(PLACES_KEY, Object.fromEntries(all.slice(-LOOKUP.keep)));
}

export const forgetPlaces = () => { remove(PLACES_KEY); remove(CHOSEN_KEY); };

// Once after new rules: "not found" on a trip doesn't count any more. What was found stays, and so does everything from home.
export function forgetOldMisses() {
  if (read(RULES_KEY) === RULES) return;
  const places = Object.entries(read(PLACES_KEY) || {});
  const left = places.filter(([key, spot]) => !key.includes('\n') || Number.isFinite(spot?.lat));
  if (left.length < places.length) write(PLACES_KEY, Object.fromEntries(left));
  write(RULES_KEY, RULES);
}

/* ---------- The place I chose for a mission myself, with "Find the place" ---------- */

const CHOSEN_KEY = 'missions.chosen.v1'; // { mission id: { lat, lng, name } }
const KEEP_CHOSEN = 100;

export function choosePlace(id, { lat, lng, name, area }) {
  const { [id]: old, ...chosen } = read(CHOSEN_KEY) || {};
  const all = [...Object.entries(chosen), [id, { lat, lng, name: [name, area].filter(Boolean).join(', ') }]]; // newest last
  write(CHOSEN_KEY, Object.fromEntries(all.slice(-KEEP_CHOSEN)));
}
// Under any of its ids: { lat, lng, name }, or null
export function chosenPlace(ids) {
  const chosen = read(CHOSEN_KEY);
  return (chosen && ids.map((id) => chosen[id]).find(Boolean)) || null;
}

/* ---------- Looking up ---------- */

let busy = false;

// Still waiting for an answer, rather than not found.
export const isLooking = (address) => busy && !isKnown(read(PLACES_KEY)?.[keyOf(address)]);

// Looked up, and nobody knows it.
export const isMissing = (address) => read(PLACES_KEY)?.[keyOf(address)]?.retryAt > Date.now();

// Looks up the addresses we don't know yet, one at a time, and calls onAnswer after each.
// getAddresses is asked again every time, because a sync can change the missions meanwhile.
export async function lookUpMissing(getAddresses, onAnswer) {
  forgetOldMisses();
  if (busy || navigator.onLine === false) return;
  const next = () => getAddresses().find((a) => !isKnown(read(PLACES_KEY)?.[keyOf(a)]));
  const failed = new Set(); // services to leave alone for the rest of this round
  busy = true;
  try {
    for (let address = next(); address; address = next()) {
      const spot = await lookUp(address, failed);
      if (!spot) return; // both failed: try again at the next sync
      if (!getAddresses().includes(address)) continue;
      remember(address, spot);
      if (!isKnown(read(PLACES_KEY)?.[keyOf(address)])) return; // can't save: don't keep asking
      onAnswer(address);
    }
  } finally {
    busy = false;
  }
}

// { lat, lng, area }, { retryAt } when nobody knows it, or null when both services fail.
export async function lookUp(address, failed = new Set(), services = [askPhoton, askNominatim]) {
  if (address.includes('\n')) return lookUpAbroad(address, failed);
  const wanted = partsOf(address);
  let street = null; // the right street, but not the house
  for (const ask of services) {
    if (failed.has(ask)) continue;
    // Waiting before every request also keeps quick reloads under the limit.
    await new Promise((resolve) => { setTimeout(resolve, LOOKUP.gapMs); });
    try {
      const hit = bestHit(await ask(address, wanted), wanted);
      if (hit?.exact) return hit.spot;
      street ||= hit?.spot;
    } catch (error) {
      console.warn('An address lookup failed', error);
      failed.add(ask);
    }
  }
  if (street) return street;
  if (failed.size >= services.length) return null;
  // With one service down, ask again tomorrow instead of in two weeks.
  return { retryAt: Date.now() + (failed.size ? 1 : LOOKUP.retryMissAfterDays) * DAY };
}

/* ---------- On a trip ---------- */

async function lookUpAbroad(key, failed) {
  const [address, name] = key.split('\n');
  const place = await findCity(name, failed);
  if (!place || !address) return place; // only the city, for where the map opens
  const wanted = Number.isFinite(place.lat) && partsAbroad(address, place);
  const what = wanted && plan(wanted, place);
  let street = null;
  for (const ask of what ? [photonAbroad, nominatimAbroad] : []) {
    const service = ask === photonAbroad ? askPhoton : askNominatim; // the same ones, so what failed at home is left alone too
    const hits = [];
    let best = null;
    for (const query of [...what.queries, ...what.wider]) {
      if (failed.has(service) || (query.tag && ask === nominatimAbroad)) continue;
      await new Promise((resolve) => { setTimeout(resolve, LOOKUP.gapMs); });
      try {
        hits.push(...await ask(query, what.box, place));
        best = bestAbroad(hits, wanted, place);
        if (best?.exact && best.isSure) return best.spot;
      } catch (error) {
        console.warn('An address lookup failed', error);
        failed.add(service);
      }
    }
    if (best?.exact) return best.spot; // with another postcode, and nothing better
    street ||= best?.spot;
  }
  if (street) return street;
  // All of a Danish address, with its postcode: something at home, on a day I'm away
  const { number, postcode } = partsOf(address);
  if (number && postcode) return lookUp(address, failed);
  if (what && failed.has(askPhoton) && failed.has(askNominatim)) return null;
  return { retryAt: Date.now() + (failed.size ? 1 : LOOKUP.retryMissAfterDays) * DAY };
}

// The trip's city, remembered like an address: see cityFrom in abroad.js. Null when nobody answers.
async function findCity(name, failed) {
  const key = `\n${name}`;
  const known = read(PLACES_KEY)?.[keyOf(key)];
  if (isKnown(known)) return known;
  // Nominatim first here: it knows the name in every language, and which Florence is the well-known one.
  const services = [
    [askNominatim, async () => cityFrom(await getJson('https://nominatim.openstreetmap.org/search', { q: name, format: 'jsonv2', limit: 10, addressdetails: 1, namedetails: 1, 'accept-language': 'en' }), name)],
    [askPhoton, async () => cityFromPhoton((await getJson('https://photon.komoot.io/api/', { q: name, limit: 5, lang: 'en', layer: 'city' })).features, name)],
  ];
  let place = null;
  for (const [service, ask] of services) {
    if (place || failed.has(service)) continue;
    await new Promise((resolve) => { setTimeout(resolve, LOOKUP.gapMs); });
    try { place = await ask(); } catch (error) {
      console.warn('A city lookup failed', error);
      failed.add(service);
    }
  }
  if (!place && failed.has(askPhoton) && failed.has(askNominatim)) return null;
  place ||= { retryAt: Date.now() + (failed.size ? 1 : LOOKUP.retryMissAfterDays) * DAY };
  remember(key, place);
  return place;
}

async function photonAbroad({ text, tag }, [south, north, west, east], { lat, lng }) {
  const { features } = await getJson('https://photon.komoot.io/api/', { q: text, limit: 15, lat, lon: lng, bbox: [west, south, east, north].join(','), ...(tag && { osm_tag: tag }) });
  return features.map(({ geometry, properties: p }) => ({
    lat: geometry.coordinates[1], lng: geometry.coordinates[0], country: p.countrycode, names: [p.name].filter(Boolean),
    street: p.street || (p.type === 'street' ? p.name : null), number: p.housenumber, postcode: p.postcode,
    city: p.city, parts: [p.district, p.locality, p.county], kind: `${p.osm_key}:${p.osm_value}`,
  }));
}
async function nominatimAbroad({ text }, [south, north, west, east], { country }) {
  const results = await getJson('https://nominatim.openstreetmap.org/search', {
    q: text, format: 'jsonv2', limit: 15, addressdetails: 1, namedetails: 1, countrycodes: country.toLowerCase(), viewbox: [west, north, east, south].join(','), bounded: 1,
  });
  return results.map(({ lat, lon, name, address: a, category, type, namedetails }) => ({
    lat, lng: lon, country: a.country_code, names: [...new Set([name, ...Object.values(namedetails || {})])].filter(Boolean),
    street: a.road || (category === 'highway' ? name : null), number: a.house_number, postcode: a.postcode,
    city: a.city || a.town || a.village || a.municipality, parts: [a.suburb, a.borough, a.city_district, a.quarter, a.neighbourhood, a.county], kind: `${category}:${type}`,
  }));
}

/* ---------- Asking ---------- */

async function getJson(url, params) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, {
    credentials: 'omit',
    referrerPolicy: 'strict-origin-when-cross-origin', // Nominatim wants to see which site asks
    signal: AbortSignal.timeout(LOOKUP.timeoutMs),
  });
  if (!response.ok) throw new Error(`${new URL(url).hostname} answered ${response.status}`);
  return response.json();
}

async function askPhoton(address, wanted) {
  const { box, center } = LOOKUP;
  const { features } = await getJson('https://photon.komoot.io/api/', {
    q: address, limit: 10, lat: center.lat, lon: center.lng,
    // Without a postcode, only look around Copenhagen.
    ...(!wanted.postcode && { bbox: [box.west, box.south, box.east, box.north].join(',') }),
  });
  return features.map(({ geometry, properties: p }) => ({
    lat: geometry.coordinates[1],
    lng: geometry.coordinates[0],
    country: p.countrycode,
    name: p.name,
    street: p.street || p.name,
    number: p.housenumber,
    postcode: p.postcode,
    district: p.district || p.city,
  }));
}

async function askNominatim(address, wanted) {
  const { box } = LOOKUP;
  const results = await getJson('https://nominatim.openstreetmap.org/search', {
    q: address, format: 'jsonv2', limit: 10, addressdetails: 1, countrycodes: 'dk', 'accept-language': 'da',
    viewbox: [box.west, box.north, box.east, box.south].join(','),
    bounded: wanted.postcode ? 0 : 1,
  });
  return results.map(({ lat, lon, name, address: a }) => ({
    lat,
    lng: lon,
    country: a.country_code,
    name,
    street: a.road || name,
    number: a.house_number,
    postcode: a.postcode,
    district: a.suburb || a.town || a.city,
  }));
}

/* ---------- Checking the answers ---------- */

// "Jægersborggade 20, 2200 København N" to its parts. Anything else is a place name.
export function partsOf(address) {
  const m = address.match(/^(\D+) (\d{1,3}) ?([A-Z]?)(?:, (\d{4}) .+)?$/);
  if (m) return { street: m[1], number: m[2] + m[3], digits: m[2], postcode: m[4] };
  return { name: address.split(',')[0], postcode: address.match(/(?<!\d)\d{4}(?= \p{Lu})/u)?.[0] };
}

// A typed address, like "jægersborggade 20a, 3. tv, 2200 København N", to the form above.
// The services don't need to know the floor and the door.
export function tidyAddress(text) {
  const address = text.trim().replace(/\s+/g, ' ').replace(/,? (danmark|denmark)$/i, '');
  const m = address.match(/^(\D+?),? (\d{1,3}) ?(\p{L}?)(?![\p{L}\d])(.*)$/u);
  if (!m) return address;
  const [, street, number, letter, rest] = m;
  const city = rest.match(/(?<!\d)(?:DK-?)?(\d{4}) (\p{L}[^,]*)$/iu);
  return `${street} ${number}${letter.toUpperCase()}${city ? `, ${city[1]} ${city[2]}` : ''}`;
}

// The services answer with something else when they don't know an address. No blip is
// better than a wrong one, so it has to be the right street or place, in Denmark.
export function bestHit(hits, wanted) {
  const same = (a, b) => Boolean(a && b) && plain(a) === plain(b);
  // "Rigshospitalet" may be "Rigshospitalet Glostrup", but "Fyn" isn't "Fynsgade".
  const words = (name) => `${name.split(/[^\p{L}\d]+/u).filter(Boolean).map(plain).join(' ')} `;
  const isPlace = (h) => plain(wanted.name).length > 2 && Boolean(h.name) && words(h.name).startsWith(words(wanted.name));
  const right = hits.filter((h) => h.country?.toUpperCase() === 'DK'
    && (!wanted.postcode || !h.postcode || h.postcode === wanted.postcode)
    && (wanted.street ? same(h.street, wanted.street) : isPlace(h)));
  const exact = wanted.street
    ? right.find((h) => same(h.number, wanted.number)) || right.find((h) => h.number === wanted.digits)
    : right[0];
  const hit = exact || right[0];
  if (!hit) return null;
  const round = (n) => Math.round(Number(n) * 1e5) / 1e5;
  const spot = { lat: round(hit.lat), lng: round(hit.lng), area: areaOf(hit.postcode) || hit.district || null };
  return { spot, exact: Boolean(exact) };
}

export function areaOf(postcode) {
  const code = Number(postcode);
  return AREAS.find(([from, to]) => code >= from && code <= to)?.[2] || null;
}

// For comparing names: "Gl. Kongevej" is "Gammel Kongevej", "Allé" is "Alle".
function plain(text) {
  return String(text).toLowerCase()
    .replace(/(?<!\p{L})gl\.? /gu, 'gammel ').replace(/(?<!\p{L})skt\.? /gu, 'sankt ')
    .normalize('NFD').replace(/[^\p{L}\d]/gu, '');
}
