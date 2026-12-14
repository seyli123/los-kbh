// My position, and how long it takes to get somewhere.
import { TRAVEL } from './config.js';

// Calls onPosition({lat, lng, heading, accuracy}) on every fix; heading is null when standing still,
// and accuracy is in metres.
// Returns a function that stops it.
export function watchPosition(onPosition, onError) {
  if (!navigator.geolocation) { onError(); return () => {}; }
  const id = navigator.geolocation.watchPosition(
    ({ coords }) => onPosition({
      lat: coords.latitude,
      lng: coords.longitude,
      heading: Number.isFinite(coords.heading) ? coords.heading : null,
      accuracy: Number.isFinite(coords.accuracy) ? coords.accuracy : null,
    }),
    (error) => onError(error),
    { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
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

// Minutes by metro, train or bus, with a suitcase.
export const transitMinutes = (from, to) =>
  Math.round(((distanceKm(from, to) * TRAVEL.detour) / TRAVEL.transitKmh) * 60) + TRAVEL.transitWait;

export function transitText(from, to) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  const minutes = transitMinutes(from, to);
  return km < TRAVEL.walkUnderKm || minutes > TRAVEL.maxBikeMinutes ? travelText(from, to) : `${minutes} min by transit`;
}

export function travelText(from, to) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  const minutes = (kmh) => Math.max(1, Math.round((km / kmh) * 60));
  if (km < 0.05) return "You're here";
  if (km < TRAVEL.walkUnderKm) return `${minutes(TRAVEL.walkKmh)} min on foot`;
  if (minutes(TRAVEL.bikeKmh) > TRAVEL.maxBikeMinutes) return `${Math.round(km)} km away`;
  return `${minutes(TRAVEL.bikeKmh)} min by bike`;
}
