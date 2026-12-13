// The real sun in Copenhagen, worked out here without any service: which skyline it is now.

const SPOT = { lat: 55.68, lng: 12.57 };
const HOUR = 3600000;
const rad = Math.PI / 180;

// { sunrise, sunset } of the day it is now in Copenhagen, also when the phone is somewhere else.
// Good to a minute or two. From the sunrise equation, as in the Astronomical Almanac.
export function sunTimes(now = new Date()) {
  const day = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
  const n = Math.round(Date.parse(`${day}T12:00:00Z`) / 86400000 - 10957.5); // days since 1 January 2000, 12:00
  const noon = n + 0.0008 - SPOT.lng / 360;
  const anomaly = (357.5291 + 0.98560028 * noon) % 360;
  const center = 1.9148 * Math.sin(anomaly * rad) + 0.02 * Math.sin(2 * anomaly * rad) + 0.0003 * Math.sin(3 * anomaly * rad);
  const longitude = (anomaly + center + 180 + 102.9372) % 360;
  const transit = noon + 0.0053 * Math.sin(anomaly * rad) - 0.0069 * Math.sin(2 * longitude * rad);
  const declination = Math.asin(Math.sin(longitude * rad) * Math.sin(23.4397 * rad));
  // The sun is up once its edge is, and the air bends its light: -0.833 degrees
  const angle = Math.acos((Math.sin(-0.833 * rad) - Math.sin(SPOT.lat * rad) * Math.sin(declination)) / (Math.cos(SPOT.lat * rad) * Math.cos(declination))) / rad;
  const at = (days) => new Date((days + 10957.5) * 86400000);
  return { sunrise: at(transit - angle / 360), sunset: at(transit + angle / 360) };
}

// 'sunrise' and 'sunset' are from an hour before to an hour after.
export function skyNow(now = new Date()) {
  const { sunrise, sunset } = sunTimes(now);
  const near = (time) => Math.abs(now - time) < HOUR;
  if (near(sunrise)) return 'sunrise';
  if (near(sunset)) return 'sunset';
  return now > sunrise && now < sunset ? 'day' : 'night';
}
