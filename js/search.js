// Searching a place by its name, for the map. Photon gets what I typed and roughly where I am: the position is rounded
// here to about a kilometre, so an exact one can't leave the phone this way. What I chose is only remembered on this phone.
import { AREAS, CATEGORIES, SEARCH } from './config.js';
import { read, remove, write } from './storage.js';

const RECENT_KEY = 'missions.recent.v1';

/* ---------- What kind of place it is: the icon and colour of a category, and a word ---------- */

const look = (category, icon = CATEGORIES[category].icon) => ({ icon, color: CATEGORIES[category].color });
const KINDS = [
  [/^(shop:(supermarket|convenience|grocery|greengrocer|deli|butcher|kiosk|alcohol)|amenity:marketplace)$/, look('groceries')],
  [/^shop:(hairdresser|beauty|cosmetics)$/, look('barber')],
  [/^(shop:bicycle.*|amenity:bicycle.*)$/, look('bike')],
  [/^(shop:(laundry|dry_cleaning)|amenity:laundry)$/, look('laundry')],
  [/^amenity:(post_office|parcel_locker)$/, look('parcel')],
  [/^shop:/, look('clothes')],
  [/^amenity:(restaurant|fast_food|cafe|food_court|ice_cream)$/, look('meal')],
  [/^amenity:(bar|pub|biergarten|nightclub|cinema|theatre|arts_centre)$/, look('plans')],
  [/^(amenity:(dentist|doctors|clinic|hospital|pharmacy|veterinary)|healthcare:.*)$/, look('health')],
  [/^leisure:(fitness_centre|sports_centre|sports_hall|swimming_pool|stadium|pitch)$/, look('gym')],
  [/^amenity:(bank|atm|bureau_de_change)$/, look('bill')],
  [/^(aeroway:|aerialway:)/, look('travel', 'plane')],
  [/^(railway:|building:train_station|public_transport:station)/, look('travel', 'train')],
  [/^(highway:bus_stop|amenity:(bus_station|ferry_terminal)|public_transport:)/, look('travel', 'bus')],
  [/^(office:|amenity:(university|college|school|library|townhall))/, look('work')],
  [/^tourism:(hotel|hostel|guest_house|apartment|motel)$/, look('home', 'moon')],
  [/^(tourism:|historic:|leisure:|natural:)/, look('other')],
];
const PLAIN = { icon: 'pin', color: CATEGORIES.other.color };
const WORDS = { house: 'Address', residential: 'Address', street: 'Street', city: 'City', town: 'Town', fitness_centre: 'Gym', train_station: 'Station', aerodrome: 'Airport', doctors: 'Doctor' };

function kindOf(p) {
  if (p.osm_key === 'highway' && p.type === 'street') return { ...PLAIN, type: 'Street' };
  if (!p.name || p.osm_key === 'building' && p.osm_value !== 'train_station') return { ...PLAIN, icon: 'house', type: p.name ? 'Building' : 'Address' };
  const kind = KINDS.find(([test]) => test.test(`${p.osm_key}:${p.osm_value}`))?.[1] || PLAIN;
  const word = p.osm_value && p.osm_value !== 'yes' ? p.osm_value : p.osm_key || 'place';
  return { ...kind, type: WORDS[word] || word[0].toUpperCase() + word.slice(1).replace(/_/g, ' ') };
}

/* ---------- Photon's answer ---------- */

// Our own names for Copenhagen, and elsewhere the city and the country
function areaOf(p) {
  const code = Number(p.postcode);
  const isDanish = p.countrycode?.toUpperCase() === 'DK';
  const ours = isDanish && AREAS.find(([from, to]) => code >= from && code <= to)?.[2];
  return ours || [p.city || p.district || p.county || p.state, !isDanish && p.country].filter((part) => part && part !== p.name).join(', ');
}

// { name, type, icon, color, area, lat, lng }
export function placesFrom(features) {
  const places = [];
  for (const { geometry, properties: p } of features || []) {
    const [lng, lat] = geometry?.coordinates || [];
    const address = [p?.street, p?.housenumber].filter(Boolean).join(' ');
    const name = p?.name || address;
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const place = { name, ...kindOf(p), area: [p.name && address, areaOf(p)].filter(Boolean).join(', '), lat, lng };
    // One street has many pieces on the map, and one station many platforms.
    const isSame = (other) => other.name.toLowerCase() === name.toLowerCase()
      && (other.type === 'Street' && place.type === 'Street' && other.area === place.area || Math.abs(other.lat - lat) < 0.0025 && Math.abs(other.lng - lng) < 0.0045);
    if (!places.some(isSame)) places.push(place);
  }
  return places.slice(0, SEARCH.results);
}

const rounded = (n) => Number(n.toFixed(SEARCH.positionDecimals));
export async function askPhoton(text, near, signal) {
  // A few more than we show, because some of them are the same
  const query = new URLSearchParams({ q: text, limit: SEARCH.results * 2, lang: 'en', lat: rounded(near.lat), lon: rounded(near.lng) });
  const response = await fetch(`https://photon.komoot.io/api/?${query}`, { credentials: 'omit', signal });
  if (!response.ok) throw Object.assign(new Error(`Photon answered ${response.status}`), { code: 'server' });
  return placesFrom((await response.json()).features);
}

/* ---------- One search at a time ---------- */

// onChange gets { status: 'short' | 'searching' | 'found' | 'none' | 'offline' | 'failed', places }. An answer to what I typed
// before never shows: its request is cancelled as soon as I type on.
export function createSearch({ onChange, ask = askPhoton }) {
  let timer = 0;
  let running = null;
  function stop() {
    clearTimeout(timer);
    running?.abort();
    running = null;
  }
  async function search(text, near) {
    const mine = new AbortController();
    running = mine;
    const tooLong = setTimeout(() => mine.abort('slow'), SEARCH.timeoutMs);
    try {
      const places = await ask(text, near, mine.signal);
      if (running === mine) onChange({ status: places.length ? 'found' : 'none', places });
    } catch (error) {
      if (running !== mine) return;
      const isOffline = navigator.onLine === false || error instanceof TypeError; // what fetch throws without a connection
      onChange({ status: isOffline ? 'offline' : 'failed', places: [] });
    } finally {
      clearTimeout(tooLong);
      if (running === mine) running = null;
    }
  }
  return {
    stop,
    type(value, near) {
      stop();
      const text = value.trim().replace(/\s+/g, ' ').slice(0, 120);
      if (text.length < SEARCH.letters) { onChange({ status: 'short', places: [] }); return; }
      if (navigator.onLine === false) { onChange({ status: 'offline', places: [] }); return; }
      onChange({ status: 'searching', places: [] });
      timer = setTimeout(search, SEARCH.waitMs, text, near);
    },
  };
}

/* ---------- The last places I chose ---------- */

export const recentPlaces = () => read(RECENT_KEY) || [];
export const clearRecent = () => remove(RECENT_KEY);
export function rememberPlace({ name, type, icon, color, area, lat, lng }) {
  const others = recentPlaces().filter((p) => p.name !== name || p.lat !== lat || p.lng !== lng);
  write(RECENT_KEY, [{ name, type, icon, color, area, lat, lng }, ...others].slice(0, SEARCH.recent));
}
