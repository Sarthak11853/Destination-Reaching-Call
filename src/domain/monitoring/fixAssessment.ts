import { FIX_RULES } from '../../config/constants';
import { distanceM } from '../geo/geo';
import type { LatLng, LocationFix } from '../geo/types';

export type RingVerdict = 'inside' | 'outside' | 'ambiguous';

/**
 * Decides whether a fix places the user inside a ring of radius `radiusM`, accounting
 * for its accuracy circle:
 *   inside    — the accuracy circle is inside the ring, or the centre is inside and
 *               accuracy is good enough to trust;
 *   outside   — the centre is outside the ring;
 *   ambiguous — centre inside but accuracy too poor to be sure.
 */
export function assessRing(distance: number, accuracyM: number | null, radiusM: number): RingVerdict {
  const acc = accuracyM ?? FIX_RULES.minTrustedAccuracyM;
  if (distance > radiusM) return 'outside';
  if (distance + acc <= radiusM) return 'inside';
  if (acc <= Math.max(radiusM, FIX_RULES.minTrustedAccuracyM)) return 'inside';
  return 'ambiguous';
}

/**
 * Drops fixes that would mislead the alarm: stale, non-finite, or implying an
 * impossible jump from the last accepted fix. Returns accepted fixes oldest-first.
 */
export function filterFixes(fixes: LocationFix[], lastAccepted: LocationFix | null, now: number): LocationFix[] {
  const accepted: LocationFix[] = [];
  let prev = lastAccepted;
  for (const fix of [...fixes].sort((a, b) => a.timestamp - b.timestamp)) {
    if (!Number.isFinite(fix.latitude) || !Number.isFinite(fix.longitude)) continue;
    if (now - fix.timestamp > FIX_RULES.maxAgeMs) continue;
    if (prev && fix.timestamp <= prev.timestamp) continue;
    if (prev) {
      const dt = (fix.timestamp - prev.timestamp) / 1000;
      const slack = (fix.accuracyM ?? 0) + (prev.accuracyM ?? 0);
      const implied = Math.max(0, distanceM(prev, fix) - slack) / Math.max(dt, 1);
      if (implied > FIX_RULES.maxPlausibleSpeedMps) continue;
    }
    accepted.push(fix);
    prev = fix;
  }
  return accepted;
}

/**
 * Whether a cached fix proves a geofence ENTER is wrong: even after the furthest the
 * user could have travelled since the fix, they would still be outside the ring.
 */
export function fixVetoesEnter(fix: LocationFix, center: LatLng, radiusM: number, maxSpeedMps: number, now: number): boolean {
  const ageMs = now - fix.timestamp;
  if (ageMs < 0 || ageMs > FIX_RULES.vetoFixMaxAgeMs) return false;
  const couldHaveMoved = Math.max(fix.speedMps ?? 0, maxSpeedMps) * (ageMs / 1000);
  return distanceM(fix, center) - (fix.accuracyM ?? 0) - couldHaveMoved > radiusM;
}
