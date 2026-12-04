/**
 * Third-party providers. Both are free, keyless and OpenStreetMap-based. Their usage
 * policies ask for fair use and attribution; for large-scale production traffic,
 * point these at a self-hosted instance or a commercial plan — nothing else changes.
 */
export const MAP_STYLES = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
} as const;

export const MAP_ATTRIBUTION = '© OpenStreetMap contributors · OpenFreeMap';

export const PHOTON_BASE_URL = 'https://photon.komoot.io/api/';

/** Generic client identifier — never includes user or device details. */
export const HTTP_USER_AGENT = 'NearYet/1.0 (destination alarm app)';
