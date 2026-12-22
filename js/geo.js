// My position, and how long it takes to get somewhere.
import { TRAVEL } from './config.js';

// Calls onPosition({lat, lng, heading, accuracy}) on every fix; heading is null when standing still,
// and accuracy is in metres.
// Returns a function that stops it.
// `isRiding`: with the GPS on, never one from before.
export function watchPosition(onPosition, onError, { isRiding = false } = {}) {
  if (!navigator.geolocation) { onError(); return () => {}; }
  const id = navigator.geolocation.watchPosition(
    ({ coords }) => onPosition({
      lat: coords.latitude,
      lng: coords.longitude,
      heading: Number.isFinite(coords.heading) && coords.heading >= 0 ? coords.heading : null,
      accuracy: Number.isFinite(coords.accuracy) ? coords.accuracy : null,
    }),
    (error) => onError(error),
    { enableHighAccuracy: true, maximumAge: isRiding ? 0 : 10000, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// "340 m", "2.1 km", "1,200 km"
export function distanceText(meters) {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return meters < 100000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters / 1000).toLocaleString('en-GB')} km`;
}

// Minutes by metro, train or bus, with a suitcase.
export const transitMinutes = (from, to) =>
  Math.round(((distanceKm(from, to) * TRAVEL.detour) / TRAVEL.transitKmh) * 60) + TRAVEL.transitWait;

export function transitText(from, to) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  const minutes = transitMinutes(from, to);
  return km < TRAVEL.walkUnderKm || minutes > TRAVEL.maxBikeMinutes ? travelText(from, to) : `${minutes} min by transit`;
}

// Minutes by bike, or on foot when it's close. Null when it's too far for that, and 0 when I'm there.
export function travelMinutes(from, to) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  if (km < 0.05) return 0;
  const minutes = Math.max(1, Math.round((km / (km < TRAVEL.walkUnderKm ? TRAVEL.walkKmh : TRAVEL.bikeKmh)) * 60));
  return minutes > TRAVEL.maxBikeMinutes ? null : minutes;
}

export function travelText(from, to) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  const minutes = travelMinutes(from, to);
  if (minutes === 0) return "You're here";
  if (minutes === null) return `${Math.round(km)} km away`;
  return `${minutes} min ${km < TRAVEL.walkUnderKm ? 'on foot' : 'by bike'}`;
}
