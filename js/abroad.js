// An address on a trip: what the text says, which city that is about, and which answer is the right one. Only rules, so it's
// easy to test. places.js asks Photon and Nominatim. A place in another city never counts: no blip is better than a wrong one.
import { ABROAD } from './config.js';
import { distanceKm } from './geo.js';

/* ---------- Comparing words ---------- */

const LETTERS = { œ: 'oe', æ: 'ae', ø: 'o', ß: 'ss', ł: 'l', đ: 'd', ı: 'i' };
// "Hôtel De ville" is "hotel de ville"
export const fold = (text) => String(text ?? '').toLowerCase().replace(/[œæøßłđı]/g, (c) => LETTERS[c])
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\d]+/gu, ' ').trim();

// The long word and its short one are the same: "12 Av. Foch" and "12 Avenue Foch", "Fifth Ave" and "5th Avenue". "St" is a street
// and a saint, and so is what it stands for here.
const SHORT = {
  street: 'st', saint: 'st', sainte: 'ste', avenue: 'ave', av: 'ave', boulevard: 'blvd', bd: 'blvd', bld: 'blvd', boul: 'blvd', place: 'pl', square: 'sq',
  road: 'rd', drive: 'dr', docteur: 'dr', doctor: 'dr', lane: 'ln', court: 'ct', route: 'rte', rt: 'rte', chemin: 'ch', chem: 'ch', impasse: 'imp', allee: 'all',
  general: 'gal', gen: 'gal', marechal: 'mal', highway: 'hwy', parkway: 'pkwy', terrace: 'ter', north: 'n', south: 's', east: 'e', west: 'w', r: 'rue',
  first: '1st', second: '2nd', third: '3rd', fourth: '4th', fifth: '5th', sixth: '6th', seventh: '7th', eighth: '8th', ninth: '9th', tenth: '10th',
  strasse: 'str', gammel: 'gl', sankt: 'skt',
};
const streetWords = (street) => fold(street).replace(/(\p{L})strasse(?!\p{L})/gu, '$1str').split(' ').map((w) => (Object.hasOwn(SHORT, w) ? SHORT[w] : w));
const isStreet = (a, b) => Boolean(a && b) && streetWords(a).join('') === streetWords(b).join('');
// "Place Exemple" can be "Place Camille Exemple". Only to check a place that has the right name already.
const PARTICLES = ['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'of', 'the'];
const OTHER_STREET = ['n', 's', 'e', 'w', 'faubourg', 'petit', 'petite', 'grand', 'grande', 'vieux', 'vieille', 'nouveau', 'nouvelle', 'old', 'new', 'upper', 'lower', 'haut', 'bas'];
function isAlmostStreet(a, b) {
  const [few, many] = [a, b].map((s) => streetWords(s).filter((w) => !PARTICLES.includes(w))).sort((x, y) => x.length - y.length);
  const extra = many.filter((w) => !few.includes(w));
  return few.length > 1 && few.every((w) => many.includes(w)) && extra.length <= 1 && !extra.some((w) => OTHER_STREET.includes(w));
}

/* ---------- The trip's city ---------- */

const AREAS = ['country', 'state', 'region', 'province', 'county', 'island', 'archipelago', 'state_district'];
const TOWNS = ['city', 'town', 'village', 'municipality', 'hamlet', 'suburb', 'borough'];
const NAMES = ['name', 'name:en', 'name:da', 'name:fr', 'name:de', 'name:es', 'name:it', 'name:pt', 'short_name', 'alt_name', 'official_name'];

// From Nominatim: the best known place with exactly this name in one of its languages: { lat, lng, country, names, box, isArea }.
// "Lissabon" is Lisbon, and "Italy" is the country and not the village in Texas.
export function cityFrom(results, name) {
  const wanted = fold(name);
  const [best] = results.map((r) => ({ r, names: [...new Set(NAMES.flatMap((key) => (r.namedetails?.[key] || '').split(';')).concat(r.name || '').map(fold).filter(Boolean))] }))
    .filter(({ r, names }) => names.includes(wanted) && r.address?.country_code && [...AREAS, ...TOWNS].includes(r.addresstype))
    .sort((a, b) => (Number(b.r.importance) || 0) - (Number(a.r.importance) || 0));
  if (!best) return null;
  const { r, names } = best;
  const own = TOWNS.includes(r.addresstype) ? [r.address.city, r.address.town, r.address.village].filter(Boolean).map(fold) : [];
  return city({ lat: r.lat, lng: r.lon, country: r.address.country_code, names: [...new Set([...names, ...own])], box: r.boundingbox?.map(Number), isArea: !TOWNS.includes(r.addresstype) });
}
// From Photon, in English, when Nominatim doesn't answer
export function cityFromPhoton(features, name) {
  const wanted = fold(name);
  const hit = features.map((f) => ({ ...f.properties, at: f.geometry.coordinates }))
    .find((p) => p.osm_key === 'place' && p.type === 'city' && fold(p.name) === wanted && p.countrycode);
  if (!hit) return null;
  const [west, north, east, south] = hit.extent || [];
  return city({ lat: hit.at[1], lng: hit.at[0], country: hit.countrycode, names: [wanted], box: hit.extent && [south, north, west, east], isArea: false });
}
function city({ lat, lng, country, names, box, isArea }) {
  const spot = { lat: Number(lat), lng: Number(lng) };
  const near = [spot.lat - 0.05, spot.lat + 0.05, spot.lng - 0.07, spot.lng + 0.07];
  return { ...spot, country: country.toUpperCase(), names, box: box?.every(Number.isFinite) ? box : near, isArea };
}

/* ---------- What the text says ---------- */

const NUMBER_FIRST = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'FR', 'LU', 'MC'];
const FOUR_DIGITS = ['DK', 'NO', 'CH', 'AT', 'BE', 'LU', 'NL', 'HU', 'SI', 'BG', 'LI'];
const NO_POSTCODE_FIRST = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ'];
const ROOM = /^(?:room|hall|floor|level|gate|terminal|entrance|suite|apt|apartment|unit|salle|stand|door|zimmer|raum|sal|lokale|b[aâ]t(?:iment)?|#)(?!\p{L})|^\d+\s?(?:st|nd|rd|th|er|e|è?me)?\.?\s*(?:floor|fl|[ée]tage|sal|piano|stock)(?!\p{L})/iu;

const countryNames = (code) => {
  const names = ['en', 'da', 'fr', code.toLowerCase()].flatMap((language) => {
    try { return [new Intl.DisplayNames([language], { type: 'region' }).of(code)]; } catch { return []; }
  });
  return [...names, code, ...({ US: ['USA', 'U.S.A.', 'United States of America'], GB: ['UK', 'England', 'Scotland', 'Wales'], NL: ['Holland'] }[code] || [])].map(fold);
};

// Whether the text is the trip's city: "Lyon", "Aarhus C", "Paris 8e"
const isCityName = (text, { names, isArea }) => !isArea && names.some((name) => fold(text) === name || (fold(text).startsWith(`${name} `) && /^(\p{L}{1,2}|\d{1,2}(e|er|eme)?)$/u.test(fold(text).slice(name.length + 1))));

// "Hôtel de Ville de Lyon" and "Lyon Hôtel de Ville" to "hotel de ville"
function bare(name, { names, isArea }) {
  let text = fold(name);
  if (!isArea) {
    for (const own of [...names].sort((a, b) => b.length - a.length)) {
      if (text.startsWith(`${own} `)) text = text.slice(own.length + 1);
      if (text.endsWith(` ${own}`)) text = text.slice(0, -own.length - 1).replace(/( (de|du|d|di|of|in|i|the|la))+$/, '');
      if (text === own) return '';
    }
  }
  return text.replace(/^(the|le|la|les|l|el|il|der|die|das) (?=.)/, '');
}

// { name, number, street, postcode, town, isGuess, hasCity }: `town` is one that isn't the trip's city. All of them can be null.
// `hasCity`: the text names a city, the trip's or that town.
// `isGuess`: the street is the name too, because "21 Club" can be a bar and "12 Broadway" can't.
export function partsAbroad(address, place) {
  const { country } = place;
  const isNumberFirst = NUMBER_FIRST.includes(country);
  const countries = countryNames(country);
  const wanted = { name: null, number: null, street: null, postcode: null, town: null, isGuess: false, hasCity: false };
  let isHere = false; // it names the trip's city
  const setTown = (town) => { if (isCityName(town, place)) isHere = true; else wanted.town = town; };
  const setStreet = (number, street, isGuess = false) => Object.assign(wanted, { number: number.replace(/\s/g, ''), street, isGuess });

  // The postcode first, with its town. What is in front of it is a part of its own.
  const parts = [];
  for (const part of address.split(/[,\n]/).map((p) => p.trim())) {
    if (!part || countries.includes(fold(part))) continue;
    const found = postcodeIn(part, country);
    if (!found) { parts.push(part); continue; }
    wanted.postcode = found.postcode;
    if (found.town) setTown(found.town);
    if (found.before) parts.push(found.before);
    // "Brooklyn, NY 11201", "350 5th Ave New York NY 10118"
    if (!found.town && parts.length > (found.before ? 0 : 1) && !/^\d/.test(parts.at(-1))) setTown(parts.pop());
  }

  let unknown = null;
  for (let i = 0; i < parts.length; i++) {
    let text = parts[i];
    if (isCityName(text, place)) { isHere = true; continue; }
    if (i > 0 && (ROOM.test(text) || (NO_POSTCODE_FIRST.includes(country) && /^[A-Z]{2,3}$/.test(text)))) continue; // "2nd floor", "NY"
    if (/^\d{1,5}\s?[a-z]?$/i.test(text)) { // "12, rue Exemple", "Via Roma, 12"
      const street = parts[isNumberFirst ? i + 1 : i - 1];
      if (!street || /\d/.test(street)) continue;
      setStreet(text, street);
      if (isNumberFirst) i += 1;
      if (wanted.name === street) wanted.name = null;
      if (unknown === street) unknown = null;
      continue;
    }
    if (/\d/.test(text) && !place.isArea) { // "350 5th Ave New York", without a comma
      const own = place.names.find((name) => fold(text).endsWith(` ${name}`));
      if (own) { isHere = true; text = text.split(/\s+/).slice(0, -own.split(' ').length).join(' '); }
    }
    const [number, street] = numbered(text, isNumberFirst);
    if (street && (!wanted.street || wanted.isGuess)) setStreet(number, street, i === 0);
    else if (i > 0) unknown = text;
    if (i === 0) wanted.name = text;
  }
  if (!isHere && !wanted.town && unknown) wanted.town = unknown;
  if (wanted.name && !bare(wanted.name, place)) wanted.name = null; // only the city
  wanted.hasCity = isHere || Boolean(wanted.town);
  return wanted;
}

// { postcode, before, town }, or null. "69001 Lyon", "New York, NY 10118", "London SW1A 1AA"
function postcodeIn(part, country) {
  const last = country === 'US' ? /^(?:(.*?)\s+)?[A-Z]{2}\s+(\d{5})(?:-\d{4})?$/ : country === 'GB' ? /^(?:(.*?)\s+)?([A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/ : null;
  if (last) { const m = part.match(last); return m && { postcode: m[2], before: m[1] || null, town: null }; }
  if (NO_POSTCODE_FIRST.includes(country)) return null;
  const digits = FOUR_DIGITS.includes(country) ? '\\d{4}(?: ?[A-Z]{2}(?!\\p{L}))?' : '\\d{5}|\\d{3} \\d{2}';
  const m = part.match(new RegExp(`^(?:(.*?)\\s+)?(?:[A-Z]{1,2}-)?(${digits})\\s+(\\p{L}.*)$`, 'u'));
  if (!m) return null;
  const town = m[3].replace(/\s+cedex(?:\s+\d+)?$/i, '');
  return { postcode: town === m[3] ? m[2] : null, before: m[1] || null, town }; // a cedex has a postcode of its own
}
// "12 bis rue Exemple", or "Via Roma 12": [number, street]
function numbered(text, isNumberFirst) {
  if (isNumberFirst) return text.match(/^(\d{1,5}(?:\s?(?:bis|ter|quater)(?!\p{L})|-\d+|[A-Za-z](?!\p{L}))?)\s+(.*\p{L}.*)$/iu)?.slice(1) || [];
  const [, street, number] = text.match(/^(\p{L}[^\d]*?)\s+(\d{1,4}\s?[a-z]?)$/iu) || [];
  return [number, street];
}

/* ---------- What to ask ---------- */

const TOWN_HALL = /^(hotel de ville|mairie|city hall|town hall|rathaus|radhus|radhuset|ayuntamiento|municipio|comune|camara municipal|stadhuis|gemeentehuis)(?= |$)/;

// Where to look: { queries: [{ text, tag }], wider: [{ text }], box: [south, north, west, east] }, or null when the text is too vague
// to be sure. `wider` is without the postcode, for when the map has another one.
export function plan(wanted, place) {
  if (!wanted.street && !wanted.name) return null;
  if (place.isArea && !wanted.town && !wanted.postcode) return null; // "In Italy": which city?
  const [south, north, west, east] = place.box;
  const { aroundKm } = ABROAD;
  const [dLat, dLng] = [aroundKm / 111, aroundKm / (111 * Math.max(0.2, Math.cos((place.lat * Math.PI) / 180)))];
  const box = place.isArea ? place.box : wanted.town ? [place.lat - dLat, place.lat + dLat, place.lng - dLng, place.lng + dLng] : [south - 0.01, north + 0.01, west - 0.01, east + 0.01];
  const town = wanted.town || (place.isArea ? null : place.names[0]);
  const where = [wanted.postcode, town].filter(Boolean).join(' ');
  const name = wanted.name && bare(wanted.name, place);
  return {
    box: box.map((n) => Math.round(n * 1000) / 1000),
    queries: [
      wanted.street && { text: `${wanted.number} ${wanted.street}${where && `, ${where}`}` },
      wanted.name && { text: wanted.town ? `${wanted.name}, ${wanted.town}` : wanted.name },
      name && TOWN_HALL.test(name) && { text: wanted.town || place.names[0], tag: 'amenity:townhall' },
    ].filter(Boolean),
    wider: wanted.street && wanted.postcode && town ? [{ text: `${wanted.number} ${wanted.street}, ${town}` }] : [],
  };
}

/* ---------- Checking the answers ---------- */

const STOP = /^(railway|highway|public_transport|aeroway):|:(parking|bus_station|taxi|bicycle_parking)$/;
const code = (postcode) => fold(postcode).replace(/ /g, '').slice(0, 7);

// `hit` is { lat, lng, country, names, street, number, postcode, city, parts, kind }
const isSameCode = (hit, wanted) => Boolean(wanted.postcode && hit.postcode) && code(hit.postcode).startsWith(code(wanted.postcode));
// A business in France can have a postcode of its own (a cedex), which the map doesn't know. So another one is only wrong when the text
// names no city, or the city is another one. bestAbroad then wants the very house or name.
const isOtherCode = (hit, wanted) => Boolean(wanted.postcode && hit.postcode) && !isSameCode(hit, wanted);
function isInTown(hit, wanted, place) {
  if (hit.country?.toUpperCase() !== place.country) return false;
  if (isOtherCode(hit, wanted) && !(wanted.hasCity && hit.city)) return false;
  const towns = [hit.city, ...(hit.parts || [])].filter(Boolean).map(fold);
  if (wanted.town) return towns.includes(fold(wanted.town)) && (place.isArea || distanceKm(place, hit) <= ABROAD.aroundKm);
  if (place.isArea) return isSameCode(hit, wanted);
  if (hit.city) return place.names.includes(fold(hit.city));
  const [south, north, west, east] = place.box;
  return towns.some((t) => place.names.includes(t)) || (hit.lat >= south && hit.lat <= north && hit.lng >= west && hit.lng <= east);
}

// 0: no, 1: it begins with it ("Palais des Festivals et des Congrès"), 2: the same name
function nameFit(hit, wanted, place) {
  const name = wanted.name && bare(wanted.name, place);
  if (!name || name.length < 3) return 0;
  if (wanted.street && !wanted.isGuess && hit.street && !isAlmostStreet(hit.street, wanted.street) && !isStreet(hit.street, wanted.street)) return 0; // another shop of the same chain
  const names = (hit.names || []).map((n) => bare(n, place));
  if (names.includes(name)) return 2;
  if (TOWN_HALL.test(name) && hit.kind === 'amenity:townhall' && names.some((n) => TOWN_HALL.test(n) && n.match(TOWN_HALL)[0] === n)) return 2;
  return name.includes(' ') && !STOP.test(hit.kind || '') && names.some((n) => n.startsWith(`${name} `)) ? 1 : 0;
}

// { spot, exact, isSure }, or null. `exact` is the house or the place itself, and not only its street. `isSure`: its postcode isn't
// another one, so there's no need to look for a better one.
export function bestAbroad(hits, wanted, place) {
  const right = hits.map((h) => ({ ...h, lat: Number(h.lat), lng: Number(h.lng) })).filter((h) => isInTown(h, wanted, place));
  const [other, own] = [right.filter((h) => isOtherCode(h, wanted)), right.filter((h) => !isOtherCode(h, wanted))];
  const onStreet = (list) => (wanted.street ? list.filter((h) => isStreet(h.street, wanted.street)) : []);
  const number = fold(wanted.number).replace(/ /g, '');
  const house = (list) => onStreet(list).filter((h) => fold(h.number).replace(/ /g, '') === number);
  const named = own.map((h) => ({ h, fit: nameFit(h, wanted, place) * 2 - (STOP.test(h.kind || '') ? 1 : 0) })).filter(({ fit }) => fit > 0);
  const best = Math.max(0, ...named.map(({ fit }) => fit));
  const sameName = other.filter((h) => nameFit(h, wanted, place) === 2 && !STOP.test(h.kind || ''));
  const groups = [
    [house(own), true, true],
    [named.filter(({ fit }) => fit === best).map(({ h }) => h), true, true],
    // With another postcode, only when none has the right one: so the postcode still chooses between two
    [house(own).length ? [] : house(other), true, false],
    [named.length ? [] : sameName, true, false],
    [onStreet(own), false, false],
  ];
  for (const [list, exact, isSure] of groups) {
    if (!list.length) continue;
    // Two far apart, like two shops of a chain or both ends of a long street: nobody knows which one.
    if (list.some((h) => distanceKm(h, list[0]) > ABROAD.sameSpotKm)) continue;
    const [hit] = list;
    const round = (n) => Math.round(n * 1e5) / 1e5;
    return { spot: { lat: round(hit.lat), lng: round(hit.lng), area: hit.area || hit.city || null }, exact, isSure };
  }
  return null;
}
