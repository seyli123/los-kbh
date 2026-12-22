// Tests for js/places.js, with made-up answers from Photon and Nominatim.
// Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { LOOKUP } from '../js/config.js';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
const { areaOf, findPlace, isLooking, lookUp, lookUpMissing, partsOf, tidyAddress } = await import('../js/places.js');

const photon = (street, housenumber, postcode, more = {}) => ({
  geometry: { coordinates: [12.544427, 55.692507] },
  properties: { countrycode: 'DK', street, housenumber, postcode, ...more },
});
const nominatim = (road, house_number, postcode, more = {}) => ({
  lat: '55.7', lon: '12.6', name: '', address: { road, house_number, postcode, country_code: 'dk' }, ...more,
});

const ADDRESS = 'Jægersborggade 20, 2200 København N';
const realGap = LOOKUP.gapMs;
let requests;
let answers; // { photon, nominatim }: a list, or a status code

beforeEach(() => {
  saved.clear();
  requests = [];
  answers = { photon: [], nominatim: [] };
  LOOKUP.gapMs = 0;
  mock.method(console, 'warn', () => {});
  mock.method(globalThis, 'fetch', async (url) => {
    const { hostname, searchParams } = new URL(url);
    const service = hostname.startsWith('photon') ? 'photon' : 'nominatim';
    requests.push({ service, at: performance.now(), params: Object.fromEntries(searchParams) });
    const answer = typeof answers[service] === 'function' ? answers[service](searchParams.get('q')) : answers[service];
    if (typeof answer === 'number') return { ok: false, status: answer };
    return { ok: true, json: async () => (service === 'photon' ? { features: answer } : answer) };
  });
});
afterEach(() => mock.restoreAll());

const find = async (address, p = [], n = []) => {
  answers = { photon: p, nominatim: n };
  const hit = await lookUp(address);
  return hit?.lat ? `${hit.lat} ${hit.area}` : 'missed';
};

test('only accepts the street it asked for', async () => {
  assert.equal(await find(ADDRESS, [photon('Nørrebrogade', '20', '2200'), photon('Jægersborggade', '20', '2200')]), '55.69251 Nørrebro');
  assert.equal(requests.length, 1, 'Nominatim is not asked when Photon knows it');
  assert.equal(await find(ADDRESS, [photon('Tagensvej', '18', '2200', { name: 'A college' })]), 'missed');
  assert.equal(await find(ADDRESS, [photon('Jægersborggade', '20', '8000')]), 'missed', 'another city');
  assert.equal(await find(ADDRESS, [photon('Jægersborggade', '20', '2200', { countrycode: 'SE' })]), 'missed');
  assert.equal(await find(ADDRESS, [], [nominatim('Andengade', '20', '2200')]), 'missed');
  assert.equal(await find('Gl. Kongevej 100 B, 1850 Frederiksberg C', [photon('Gammel Kongevej', '100', '1850')]), '55.69251 Frederiksberg');
});

test('asks Nominatim for a missing house, then settles for the street', async () => {
  const street = [photon('Jægersborggade', undefined, '2200')];
  assert.equal(await find(ADDRESS, street, [nominatim('Jægersborggade', '20', '2200')]), '55.7 Nørrebro');
  assert.equal(await find(ADDRESS, street), '55.69251 Nørrebro');
});

test('finds places by name, but not similar ones', async () => {
  assert.equal(await find('Rigshospitalet', [photon('Blegdamsvej', undefined, '2100', { name: 'Rigshospitalet' })]), '55.69251 Østerbro');
  assert.equal(await find('Salon Saks', [photon('Andengade', undefined, '2100', { name: 'Salon Andet' })]), 'missed');
  assert.equal(await find('Salon Saks', [], [nominatim('Andengade', '1', '2100', { name: 'Salon Saks' })]), '55.7 Østerbro');
  assert.equal(await find('Fyn', [photon(undefined, undefined, '2100', { name: 'Fynsgade' })]), 'missed');
  assert.equal(await find('!', [photon('Andengade', '1', '2100', { name: 'Anything' })]), 'missed');
});

test('stays around Copenhagen without a postcode', async () => {
  await find('Vesterbrogade 100');
  assert.equal(requests[0].params.bbox, '12.2,55.5,12.75,55.85');
  assert.equal(requests[1].params.bounded, '1');
  await find(ADDRESS);
  assert.equal(requests[2].params.bbox, undefined);
  assert.equal(requests[3].params.bounded, '0');
});

test('waits a second before every request', async () => {
  LOOKUP.gapMs = realGap;
  assert.ok(realGap > 1000);
  const start = performance.now();
  await find('Nowhere 1');
  assert.ok(requests[0].at - start >= 1000);
  assert.ok(requests[1].at - requests[0].at >= 1000);
});

test('remembers hits and misses', async () => {
  answers.photon = (q) => (q === ADDRESS ? [photon('Jægersborggade', '20', '2200')] : []);
  const seen = [];
  const addresses = () => [ADDRESS, ADDRESS.toUpperCase(), 'Nowhere 1'];
  await lookUpMissing(addresses, (a) => seen.push(a));
  assert.deepEqual(seen, [ADDRESS, 'Nowhere 1']);
  assert.equal(findPlace(ADDRESS).area, 'Nørrebro');
  assert.equal(findPlace('Nowhere 1'), null);
  const before = requests.length;
  await lookUpMissing(addresses, () => assert.fail('nothing left to look up'));
  assert.equal(requests.length, before);
  mock.method(Date, 'now', () => new Date().getTime() + 15 * 86400000);
  await lookUpMissing(addresses, () => {});
  assert.equal(requests.length, before + 2, 'a miss is tried again after two weeks');
});

test('leaves a failing service alone, and stops when both fail', async () => {
  answers = { photon: 503, nominatim: [] };
  await lookUpMissing(() => ['Nowhere 1', 'Nowhere 2'], () => {});
  assert.deepEqual(requests.map((r) => r.service), ['photon', 'nominatim', 'nominatim']);
  saved.clear(); requests = [];
  answers = { photon: 503, nominatim: 429 };
  await lookUpMissing(() => ['Nowhere 1', 'Nowhere 2'], () => assert.fail('no answer, so nothing to show'));
  assert.equal(requests.length, 2);
  assert.equal(saved.has('missions.places.v1'), false, 'a failure is not remembered as a miss');
  assert.equal(isLooking('Nowhere 1'), false);
});

test('does not save an address that is gone by the time the answer comes', async () => {
  answers.photon = () => { current = []; return [photon('Jægersborggade', '20', '2200')]; };
  let current = [ADDRESS];
  await lookUpMissing(() => current, () => assert.fail('it is gone'));
  assert.equal(saved.has('missions.places.v1'), false);
});

test('forgets the oldest addresses first', async () => {
  saved.set('missions.places.v1', JSON.stringify(Object.fromEntries(Array.from({ length: LOOKUP.keep }, (_, i) => [`old ${i}`, { lat: 1, lng: 1 }]))));
  answers.photon = [photon('Jægersborggade', '20', '2200')];
  await lookUpMissing(() => [ADDRESS], () => {});
  assert.equal(findPlace('old 0'), null);
  assert.ok(findPlace('old 1') && findPlace(ADDRESS));
});

test('names the area from the postcode', () => {
  assert.equal(areaOf('2200'), 'Nørrebro');
  assert.equal(areaOf('1620'), 'Vesterbro');
  assert.equal(areaOf('8000'), null);
  assert.equal(areaOf(undefined), null);
});

test('tidies a typed address, and leaves out the floor and the door', () => {
  const cases = [
    ['Eksempelvej 1, 1000 København K', 'Eksempelvej 1, 1000 København K'],
    [' eksempelvej  1a, 3. tv,  1000 København K ', 'eksempelvej 1A, 1000 København K'],
    ['Eksempelvej 12 st. th 1000 København K, Danmark', 'Eksempelvej 12, 1000 København K'],
    ['Eksempelvej 1 B, 1. sal, DK-1000 København K', 'Eksempelvej 1B, 1000 København K'],
    ['Gammel Eksempelvej 104', 'Gammel Eksempelvej 104'],
    ['Eksempelgården', 'Eksempelgården'],
    ['', ''],
  ];
  for (const [typed, expected] of cases) assert.equal(tidyAddress(typed), expected, typed);
  assert.deepEqual(partsOf(tidyAddress('eksempelvej 1a, 3. tv, 1000 København K')), { street: 'eksempelvej', number: '1A', digits: '1', postcode: '1000' });
});
