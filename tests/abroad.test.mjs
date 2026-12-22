// Tests for js/abroad.js and places.js on a trip, with made-up places and made-up answers. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { LOOKUP } from '../js/config.js';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v), removeItem: (k) => saved.delete(k),
} });
const { cityFrom, partsAbroad } = await import('../js/abroad.js');
const { choosePlace, findPlace, forgetOldMisses, isMissing, lookUp, lookUpMissing, placeKey } = await import('../js/places.js');
const { loadMissions, mapLine, opensAt, tripCities, tripOn } = await import('../js/missions.js');

/* ---------- Made-up places. Lyon and New York are real, what is in them here isn't ---------- */

const LYON = { q: 'Lyon', addresstype: 'city', name: 'Lyon', importance: 0.7, lat: '45.76', lon: '4.83', boundingbox: ['45.70', '45.81', '4.77', '4.90'], address: { city: 'Lyon', country_code: 'fr' }, namedetails: { name: 'Lyon', 'name:it': 'Lione' } };
const NEW_YORK = { q: 'New York', addresstype: 'city', name: 'New York', importance: 0.9, lat: '40.71', lon: '-74.00', boundingbox: ['40.47', '40.92', '-74.26', '-73.70'], address: { city: 'New York', country_code: 'us' }, namedetails: { name: 'New York', short_name: 'NYC' } };
const AARHUS = { q: 'Aarhus', addresstype: 'city', name: 'Aarhus', importance: 0.6, lat: '56.15', lon: '10.21', boundingbox: ['56.08', '56.25', '10.05', '10.30'], address: { city: 'Aarhus', country_code: 'dk' }, namedetails: { name: 'Aarhus', 'name:de': 'Aarhus' } };

const at = (lat, lng, properties) => ({ geometry: { coordinates: [lng, lat] }, properties: { osm_key: 'amenity', osm_value: 'theatre', type: 'house', ...properties } });
const lyon = (more, lat = 45.761, lng = 4.841) => at(lat, lng, { countrycode: 'FR', city: 'Lyon', postcode: '69001', ...more });
const newYork = (more, lat = 40.751, lng = -73.991) => at(lat, lng, { countrycode: 'US', city: 'New York', district: 'Manhattan', postcode: '10001', ...more });
const copenhagen = (more) => at(55.69251, 12.54443, { countrycode: 'DK', city: 'København', postcode: '2200', ...more });

const realGap = LOOKUP.gapMs;
let requests;
let cities;  // what Nominatim knows as a city
let photon;  // features, a function of the request, or a status code
let nominatim;

beforeEach(() => {
  saved.clear();
  requests = [];
  cities = [LYON, NEW_YORK, AARHUS];
  photon = [];
  nominatim = [];
  LOOKUP.gapMs = 0;
  mock.method(console, 'warn', () => {});
  mock.method(globalThis, 'fetch', async (url) => {
    const { hostname, searchParams } = new URL(url);
    const params = Object.fromEntries(searchParams);
    const service = hostname.startsWith('photon') ? 'photon' : 'nominatim';
    const isCity = params.namedetails === '1' && !params.countrycodes;
    requests.push({ service, isCity, params });
    const known = service === 'photon' ? photon : isCity && typeof nominatim !== 'number' ? cities.filter((c) => c.q === params.q) : nominatim;
    const answer = typeof known === 'function' ? known(params) : known;
    if (typeof answer === 'number') return { ok: false, status: answer };
    return { ok: true, json: async () => (service === 'photon' ? { features: answer } : answer) };
  });
});
afterEach(() => { mock.restoreAll(); LOOKUP.gapMs = realGap; });

const find = async (address, city, answers = []) => {
  photon = answers;
  const spot = await lookUp(placeKey(address, city));
  return spot?.lat ? `${spot.lat} ${spot.area}` : 'missed';
};

/* ---------- A trip in France ---------- */

test('France: a name without its accents and capitals, in the city of the trip', async () => {
  assert.equal(await find('Theatre De l’etoile', 'Lyon', [lyon({ name: 'Théâtre de l’Étoile' })]), '45.761 Lyon');
  const [asked] = requests.filter((r) => r.service === 'photon');
  assert.equal(asked.params.bbox, '4.76,45.69,4.91,45.82', 'around Lyon, and not around Copenhagen');
  assert.equal(await find('Hôtel De ville', 'Lyon', [lyon({ name: 'Hôtel de Ville de Lyon', osm_value: 'townhall' })]), '45.761 Lyon');
  assert.equal(await find('Hôtel de ville', 'Lyon', [lyon({ name: 'Mairie de Lyon', osm_value: 'townhall' })]), '45.761 Lyon', 'the same thing');
  assert.equal(await find('Hôtel de ville', 'Lyon', [lyon({ name: 'Hôtel de Ville et des Voyageurs', osm_key: 'highway', osm_value: 'bus_stop' })]), 'missed', 'only a bus stop with a name like it');
});

test('France: a street, however it is written', async () => {
  const house = [lyon({ street: 'Rue du Docteur Exemple', housenumber: '12' }), lyon({ street: 'Rue du Docteur Exemple', housenumber: '21' }, 45.762)];
  for (const text of ['12 rue du docteur exemple, 69001 Lyon', '12, rue du Dr Exemple, 69001 Lyon, France', '12 Rue du Docteur Exemple 69001 LYON', 'Chez Kim, 12 rue du Dr. Exemple, 69001 Lyon, Frankrig', '12 rue du docteur exemple']) {
    assert.equal(await find(text, 'Lyon', house), '45.761 Lyon', text);
  }
  assert.equal(await find('12 av. Exemple, 69001 Lyon', 'Lyon', [lyon({ street: 'Avenue Exemple', housenumber: '12' })]), '45.761 Lyon');
  assert.equal(await find('12 rue Exemple, 69001 Lyon', 'Lyon', [lyon({ street: 'Avenue Exemple', housenumber: '12' })]), 'missed', 'a street isn’t an avenue');
});

test('France: the parts of an address', () => {
  const place = cityFrom([LYON], 'Lyon');
  const parts = (text) => { const { name, number, street, postcode, town } = partsAbroad(text, place); return [name, number, street, postcode, town]; };
  assert.deepEqual(parts('Palais Exemple, 1 bis place d’Exemple, 69001 Lyon, France'), ['Palais Exemple', '1bis', 'place d’Exemple', '69001', null]);
  assert.deepEqual(parts('1047 route d’Exemple, 69200 Vénissieux'), ['1047 route d’Exemple', '1047', 'route d’Exemple', '69200', 'Vénissieux']);
  assert.deepEqual(parts('Palais Exemple, 2e étage'), ['Palais Exemple', null, null, null, null]);
  assert.deepEqual(parts('12 rue Exemple, 69201 Lyon Cedex 01'), ['12 rue Exemple', '12', 'rue Exemple', null, null], 'a cedex isn’t where it is');
  assert.deepEqual(parts('Lyon, France'), [null, null, null, null, null]);
});

// The map has 69001 for all of it, and a business can have a postcode of its own without the word cedex
test('France: another postcode than the map has', async () => {
  const hall = lyon({ name: 'Hôtel de Ville de Lyon', osm_value: 'townhall', street: 'Place Exemple', housenumber: '1' });
  const full = 'Hôtel De ville, 1 Place Camille Exemple, 69214 Lyon, France';
  assert.equal(await find(full, 'Lyon', [hall]), '45.761 Lyon', 'the exact name, and the city');
  assert.ok(requests.some((r) => !r.isCity && r.params.q === '1 Place Camille Exemple, lyon'), 'also asked without the postcode');
  assert.equal(await find('Chez Kim, 1 place Exemple, 69214 Lyon', 'Lyon', [hall]), '45.761 Lyon', 'the same house, and the city');
  assert.equal(await find('Chez Kim, 1 Place Camille Exemple, 69214 Lyon', 'Lyon', [hall]), 'missed', 'the street is only almost the same');
  assert.equal(await find('Chez Kim, 3 place Exemple, 69214 Lyon', 'Lyon', [hall]), 'missed', 'another house');
  assert.equal(await find('Hôtel De ville, 1 Place Camille Exemple, 69214 Lyon', 'Lyon', [{ ...hall, properties: { ...hall.properties, city: 'Villeurbanne' } }]), 'missed', 'another city');
  assert.equal(await find('Hôtel De ville, 69214 Lyon', 'Lyon', [lyon({ name: 'Hôtel de Ville', osm_key: 'railway', osm_value: 'station' })]), 'missed', 'a stop with its name');
});

test('the postcode still chooses between two, and without a city it has to be right', async () => {
  const two = [lyon({ name: 'Musikbox', street: 'Rue Exemple', housenumber: '12' }), lyon({ name: 'Musikbox', street: 'Rue Exemple', housenumber: '12', postcode: '69009' }, 45.79)];
  assert.equal(await find('12 rue Exemple, 69009 Lyon', 'Lyon', two), '45.79 Lyon');
  assert.equal(await find('12 rue Exemple, 69001 Lyon', 'Lyon', two), '45.761 Lyon');
  assert.equal(await find('12 rue Exemple, 69005 Lyon', 'Lyon', two), 'missed', 'neither, and far apart');
  assert.equal(await find('12 rue Exemple, 69005 Lyon', 'Lyon', [two[0]]), '45.761 Lyon');
  const street = [newYork({ street: 'West 34th Street', housenumber: '20' })];
  assert.equal(await find('20 W 34th St, NY 10099', 'New York', street), 'missed', 'no city in it');
  assert.equal(await find('20 W 34th St, New York, NY 10099', 'New York', street), '40.751 New York');
});

test('not found, only asked without the postcode: the services get both', async () => {
  photon = ({ q }) => (/\d{5}/.test(q) ? [] : [lyon({ street: 'Rue Exemple', housenumber: '12' })]);
  const spot = await lookUp(placeKey('12 rue Exemple, 69214 Lyon', 'Lyon'));
  assert.equal(spot.lat, 45.761);
});

/* ---------- A trip in the US ---------- */

test('the US: the number first, the state and the zip last', async () => {
  const house = [newYork({ street: 'West 34th Street', housenumber: '20' })];
  for (const text of ['20 W 34th St, New York, NY 10001, United States', 'Musikbox, 20 W. 34th St., New York, NY 10001-1234, USA', '20 West 34th Street New York NY 10001', '20 W 34th St']) {
    assert.equal(await find(text, 'New York', house), '40.751 New York', text);
  }
  assert.equal(await find('350 Fifth Ave, New York, NY 10001', 'New York', [newYork({ street: '5th Avenue', housenumber: '350' })]), '40.751 New York');
  assert.equal(await find('20 E 34th St, New York, NY', 'New York', house), 'missed', 'the other side of town');
  assert.equal(await find('Musikbox, 5 Main St, Brooklyn, NY 11201', 'New York', [newYork({ street: 'Main Street', housenumber: '5', postcode: '11201', district: 'Brooklyn' })]), '40.751 New York', 'its district');
  assert.equal(await find('21 Club', 'New York', [newYork({ name: '21 Club', street: 'West 52nd Street' })]), '40.751 New York', 'a name with a number in front');
});

/* ---------- Never another city ---------- */

test('the same name in two cities: only the one I’m in counts', async () => {
  const both = [lyon({ name: 'Musikbox', city: 'Villeurbanne', postcode: '69100' }, 45.77, 4.88), lyon({ name: 'Musikbox' }), newYork({ name: 'Musikbox' }), copenhagen({ name: 'Musikbox' })];
  assert.equal(await find('Musikbox', 'Lyon', both), '45.761 Lyon');
  assert.equal(await find('Musikbox', 'New York', both), '40.751 New York');
  assert.equal(await find('Musikbox', 'Lyon', [both[0], both[2], both[3]]), 'missed', 'next to Lyon isn’t Lyon');
  assert.equal(await find('Musikbox, Villeurbanne', 'Lyon', both), '45.77 Villeurbanne', 'unless the address says so');
  assert.equal(await find('Musikbox, Paris', 'Lyon', both), 'missed', 'it isn’t here at all');
});

test('two of the same name in one city: nobody knows which one', async () => {
  const shops = [lyon({ name: 'Café Exemple', street: 'Rue Un' }), lyon({ name: 'Café Exemple', street: 'Rue Deux' }, 45.79)];
  assert.equal(await find('Café Exemple', 'Lyon', shops), 'missed');
  assert.equal(await find('Café Exemple, 3 rue Deux, 69001 Lyon', 'Lyon', shops), '45.79 Lyon', 'the street says which');
});

test('only the city, or only a country: too vague to ask', async () => {
  cities.push({ ...LYON, q: 'France', addresstype: 'country', name: 'France', importance: 0.9, namedetails: { name: 'France' }, address: { country_code: 'fr' } });
  assert.equal(await find('Lyon, France', 'Lyon', [lyon({ name: 'Lyon' })]), 'missed');
  assert.equal(await find('Théâtre', 'France', [lyon({ name: 'Théâtre' })]), 'missed');
  assert.equal(requests.filter((r) => !r.isCity).length, 0);
  assert.equal(await find('Théâtre, 69001 Lyon', 'France', [lyon({ name: 'Théâtre' })]), '45.761 Lyon');
});

test('the city: the best known one with that name, in any language', () => {
  const small = { ...LYON, importance: 0.2, lat: '30', address: { village: 'Lyon', country_code: 'us' }, addresstype: 'village' };
  assert.equal(cityFrom([small, LYON], 'lyon').country, 'FR');
  assert.equal(cityFrom([LYON], 'Lione').country, 'FR');
  assert.equal(cityFrom([LYON], 'Lyonne'), null, 'not one that only looks like it');
});

/* ---------- Home, and what is remembered ---------- */

test('home in Denmark: as before, also for a whole Danish address on a trip', async () => {
  const street = [copenhagen({ street: 'Jægersborggade', housenumber: '20' })];
  assert.equal(await find('Jægersborggade 20, 2200 København N', null, street), '55.69251 Nørrebro');
  assert.equal(await find('Théâtre de l’Étoile', null, [lyon({ name: 'Théâtre de l’Étoile' })]), 'missed');
  assert.equal(requests.at(-2).params.bbox, '12.2,55.5,12.75,55.85');
  assert.equal(await find('Jægersborggade 20, 2200 København N', 'Lyon', street), '55.69251 Nørrebro');
  assert.equal(await find('Eksempelhuset, Eksempelvej 1, 8000 Aarhus C', 'Aarhus', [at(56.15, 10.2, { countrycode: 'DK', city: 'Aarhus', postcode: '8000', street: 'Eksempelvej', housenumber: '1' })]), '56.15 Aarhus');
});

test('an old “not found” from Denmark is asked again on a trip, and each city has its own answer', async () => {
  const [home, away, other] = [placeKey('Hôtel De ville'), placeKey('Hôtel De ville', 'Lyon'), placeKey('Hôtel De ville', 'New York')];
  saved.set('missions.places.v1', JSON.stringify({ 'hôtel de ville': { retryAt: Date.now() + 10 * 86400000 } }));
  assert.ok(isMissing(home) && !isMissing(away));
  photon = [lyon({ name: 'Hôtel de Ville', osm_value: 'townhall' })];
  const found = [];
  await lookUpMissing(() => [home, away, other], (key) => found.push(key));
  assert.deepEqual(found, [away, other], 'not the one at home');
  assert.equal(findPlace(away).lat, 45.761);
  assert.ok(findPlace(other) === null && isMissing(other) && isMissing(home));
  const before = requests.length;
  await lookUpMissing(() => [home, away, other], () => assert.fail('all known'));
  assert.equal(requests.length, before);
  assert.equal(requests.filter((r) => r.isCity).length, 2, 'each city once');
});

test('old “not found” answers from trips are forgotten, once', () => {
  const later = Date.now() + 10 * 86400000;
  const hit = { lat: 45.7, lng: 4.8 };
  saved.set('missions.places.v1', JSON.stringify({ 'musikbox': { retryAt: later }, 'musikbox\nlyon': { retryAt: later }, 'theatre\nlyon': hit, '\nlyon': { ...hit, box: [1, 2, 3, 4] } }));
  forgetOldMisses();
  const left = () => Object.keys(JSON.parse(saved.get('missions.places.v1')));
  assert.deepEqual(left(), ['musikbox', 'theatre\nlyon', '\nlyon']);
  saved.set('missions.places.v1', JSON.stringify({ 'new\nlyon': { retryAt: later } }));
  forgetOldMisses();
  assert.deepEqual(left(), ['new\nlyon'], 'only once');
});

test('nobody answers: not remembered as a miss', async () => {
  photon = nominatim = 503;
  await lookUpMissing(() => [placeKey('Théâtre', 'Lyon')], () => assert.fail('no answer'));
  assert.equal(saved.has('missions.places.v1'), false);
});

/* ---------- Which missions ---------- */

const now = new Date();
const day = (n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12).toLocaleDateString('sv-SE');

test('only a mission on a day of the trip, and not a flight, a train or a hotel', () => {
  const mission = (id, more) => ({ id, title: id, category: 'plans', chapter: 'evening', time: '18:00', address: 'Hôtel De ville', place: 'Hôtel De ville', dueDate: day(0), source: 'calendar', ...more });
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'made-up' }));
  saved.set('missions.cache.v1', JSON.stringify({
    trips: [{ place: 'Lyon', from: day(-1), to: day(2) }, { place: 'New York', from: day(2), to: day(4) }],
    missions: [mission('today'), mission('hotel', { category: 'travel' }), mission('train', { category: 'travel', travel: { mode: 'train' } }), mission('undated', { dueDate: null, time: null })],
    upcoming: [mission('change', { dueDate: day(2) }), mission('later', { dueDate: day(5) })],
  }));
  const lookups = Object.fromEntries(loadMissions().map((m) => [m.id, m.lookup]));
  assert.deepEqual(lookups, { today: 'Hôtel De ville\nLyon', hotel: 'Hôtel De ville', train: 'Hôtel De ville', undated: 'Hôtel De ville', change: 'Hôtel De ville\nNew York', later: 'Hôtel De ville' });
  assert.equal(tripOn(day(5)), null);
});

const onTrip = (trips, missions = []) => {
  saved.set('missions.settings.v1', JSON.stringify({ mode: 'live', url: 'https://script.google.com/macros/s/made-up/exec', key: 'made-up' }));
  saved.set('missions.cache.v1', JSON.stringify({ trips, missions, upcoming: [] }));
};

test('before there is a position, the map opens on the trip’s city, and never at home', async () => {
  const home = { lat: 55.69, lng: 12.55 };
  const there = { lat: 45.75, lng: 4.85 };
  onTrip([{ place: 'Lyon', from: day(-1), to: day(1) }, { place: 'Rome', from: day(5), to: day(6) }, { place: 'Aarhus', from: day(-9), to: day(-8) }]);
  assert.deepEqual(tripCities(), ['\nLyon', '\nRome'], 'also the next one, before I leave');
  assert.equal(opensAt(home).zoom, 4, 'not known yet: Europe');
  await lookUpMissing(() => ['\nLyon'], () => {});
  assert.equal(requests.length, 1, 'only the city');
  assert.deepEqual([opensAt(home).lat, opensAt(null).lat, opensAt(home).zoom], [45.76, 45.76, 13.4]);
  assert.equal(opensAt(there), there, 'where I was in that city');
  onTrip([{ place: 'Lyon', from: day(1), to: day(2) }]);
  assert.equal(opensAt(home), home, 'not on a trip today');
  assert.equal(opensAt(null), null);
});

test('the place I chose for a mission, also under its other id', () => {
  const mission = (id, more) => ({ id, title: id, category: 'plans', chapter: 'evening', time: '18:00', dueDate: day(0), source: 'calendar', ...more });
  onTrip([], [mission('a', { address: 'Nowhere 1', place: 'Nowhere' }), mission('b', { aliases: ['old'] }), mission('c')]);
  choosePlace('a', { name: 'Musikbox', area: 'Eksempelvej 1, Lyon', lat: 45.7, lng: 4.8 });
  choosePlace('old', { name: 'Musikbox', area: 'Eksempelvej 1, Lyon', lat: 45.7, lng: 4.8 });
  const [a, b, c] = loadMissions();
  assert.deepEqual([a.lat, a.place, a.isChosen], [45.7, 'Nowhere', true]);
  assert.deepEqual([b.lng, b.place, b.atHome], [4.8, 'Musikbox, Eksempelvej 1, Lyon', false]);
  assert.deepEqual([c.lat ?? null, c.isChosen], [null, undefined]);
});

test('the line under the title of the map', () => {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const date = at.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  const n = Number(day(3).slice(8));
  assert.match(mapLine({ isNow: true, to: day(3) }, 4, at), new RegExp(`^${date} · Trip to the ${n}(st|nd|rd|th)$`));
  assert.equal(mapLine({ isNow: true, to: day(0) }, 4, at), `${date} · Trip ends today`);
  assert.equal(mapLine({ isNow: false, to: day(3) }, 1, at), `${date} · 1 mission left`);
  assert.equal(mapLine(null, 0, at), `${date} · 0 missions left`);
});
