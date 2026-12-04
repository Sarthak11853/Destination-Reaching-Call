export type UnitSystem = 'metric' | 'imperial';

const M_PER_MILE = 1609.344;
const FT_PER_M = 3.28084;

/** Human-friendly distance: "350 m", "4.2 km", "12 km", "0.3 mi", "800 ft". */
export function formatDistance(meters: number, units: UnitSystem = 'metric'): string {
  if (!Number.isFinite(meters)) return '—';
  const m = Math.max(0, meters);
  if (units === 'imperial') {
    const miles = m / M_PER_MILE;
    if (miles < 0.1) return `${Math.round((m * FT_PER_M) / 10) * 10} ft`;
    return `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
  }
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  const km = m / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function formatCoordinate(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

/** "2 min", "1 h 5 min" — used for ETA-style hints, never for alarm decisions. */
export function formatDuration(seconds: number): string {
  const totalMin = Math.max(1, Math.round(seconds / 60));
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const min = totalMin % 60;
  return min ? `${h} h ${min} min` : `${h} h`;
}
