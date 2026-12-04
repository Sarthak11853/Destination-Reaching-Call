import type { LatLng } from '../../domain/geo/types';

export interface PlaceSuggestion {
  id: string;
  name: string;
  address: string;
  coordinate: LatLng;
}

/** Swap implementations (Photon, self-hosted, commercial) without touching the UI. */
export interface GeocodingProvider {
  search(query: string, opts: { near?: LatLng | null; signal?: AbortSignal; language?: string }): Promise<PlaceSuggestion[]>;
}
