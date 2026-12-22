// My position, and how long it takes to get somewhere.
import { ROUTES, TRAVEL } from './config.js';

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

// Minutes from one place to another, `mode` one of ROUTES.modes: an estimate. Null when it's too far for that, and 0 when I'm there.
export function travelMinutes(from, to, mode) {
  const km = distanceKm(from, to) * TRAVEL.detour;
  if (km < TRAVEL.hereKm) return 0;
  const { kmh, nearKm = Infinity, farKmh = kmh, wait = 0, maxMinutes } = ROUTES.modes[mode];
  const hours = Math.min(km, nearKm) / kmh + Math.max(0, km - nearKm) / farKmh;
  const minutes = Math.max(1, Math.round(hours * 60) + wait);
  return minutes > maxMinutes ? null : minutes;
}
