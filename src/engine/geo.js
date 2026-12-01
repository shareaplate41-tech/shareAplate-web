export const FOOD_CATEGORIES = [
  'Prepared Meals',
  'Bakery & Bread',
  'Produce & Salads',
  'Dairy & Desserts',
  'Packaged Dry Goods',
];

export const RADIUS_TIERS_KM = [5, 10, 20, 35];

export const CITY_ZONES = [
  { name: 'MG Road Central', coordinates: { lat: 12.9716, lng: 77.5946 } },
  { name: 'Indiranagar West', coordinates: { lat: 12.981, lng: 77.605 } },
  { name: 'Ulsoor West', coordinates: { lat: 12.978, lng: 77.601 } },
  { name: 'Richmond Circle', coordinates: { lat: 12.9612, lng: 77.583 } },
  { name: 'Shantinagar', coordinates: { lat: 12.952, lng: 77.576 } },
  { name: 'Koramangala', coordinates: { lat: 12.938, lng: 77.624 } },
  { name: 'Malleshwaram', coordinates: { lat: 12.992, lng: 77.571 } },
  { name: 'Domlur', coordinates: { lat: 12.955, lng: 77.642 } },
  { name: 'Banaswadi (~7.5 km)', coordinates: { lat: 13.025, lng: 77.638 } },
  { name: 'HSR Sector 2 (~12 km)', coordinates: { lat: 12.89, lng: 77.665 } },
  { name: 'Whitefield (~16 km)', coordinates: { lat: 12.9698, lng: 77.75 } },
  { name: 'Yelahanka New Town (~21 km)', coordinates: { lat: 13.115, lng: 77.72 } },
];

/**
 * Calculate Haversine distance in kilometers between two { lat, lng } coordinates.
 */
export function calculateDistanceKm(coordA, coordB) {
  if (!coordA || !coordB) return 999;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(coordB.lat - coordA.lat);
  const dLng = toRad(coordB.lng - coordA.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(coordA.lat)) *
      Math.cos(toRad(coordB.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

/**
 * Convert "HH:MM" 24-hour string into minutes from midnight.
 */
export function timeStringToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Convert minutes from midnight (wrapped 0..1439) to "HH:MM" 24-hour string.
 */
export function minutesToTimeString(totalMinutes) {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Format "HH:MM" into human-readable "9:30 PM".
 */
export function formatDisplayTime(timeStr) {
  if (!timeStr) return '—';
  const mins = timeStringToMinutes(timeStr);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Compute minutes remaining from simMinutes until target "HH:MM" (handles past-midnight deadlines).
 */
export function minutesRemaining(simMinutes, targetTimeStr) {
  const target = timeStringToMinutes(targetTimeStr);
  // Handle cross-midnight windows cleanly:
  // - Evening sim time (>=12:00) with early-morning deadline (<06:00) -> next day (+1440)
  // - Early-morning sim time (<06:00) with previous-evening deadline (>=12:00) -> past (-1440)
  let diff = target - simMinutes;
  if (simMinutes >= 720 && target < 360) {
    diff += 1440;
  } else if (simMinutes < 360 && target >= 720) {
    diff -= 1440;
  }
  return diff;
}

/**
 * Request the device's current GPS coordinates via browser Geolocation API.
 */
export function getCurrentGpsCoordinates() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Browser geolocation is not supported on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Math.round(pos.coords.latitude * 100000) / 100000,
          lng: Math.round(pos.coords.longitude * 100000) / 100000,
        });
      },
      (err) => {
        reject(new Error(err.message || 'Location permission denied.'));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  });
}
