export interface LatLng {
  latitude: number;
  longitude: number;
}

/** A location sample from any source (OS update, cached fix, simulator). */
export interface LocationFix extends LatLng {
  /** Horizontal accuracy radius in metres; null when the platform did not report one. */
  accuracyM: number | null;
  /** Speed in m/s; null/negative when unknown. */
  speedMps: number | null;
  /** Epoch milliseconds when the fix was measured. */
  timestamp: number;
}
