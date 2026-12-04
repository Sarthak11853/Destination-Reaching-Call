import { HTTP_USER_AGENT, PHOTON_BASE_URL } from '../../config/providers';
import { SEARCH } from '../../config/constants';
import type { GeocodingProvider, PlaceSuggestion } from './types';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id?: number;
    osm_type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
    type?: string;
  };
}

/** Bounded in-memory LRU so retyping a query costs no request. */
class LruCache<V> {
  private map = new Map<string, V>();
  constructor(private readonly max: number) {}
  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }
  set(key: string, v: V) {
    this.map.delete(key);
    this.map.set(key, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }
}

export function toSuggestion(f: PhotonFeature): PlaceSuggestion | null {
  const p = f.properties;
  const [longitude, latitude] = f.geometry.coordinates;
  const street = [p.street, p.housenumber].filter(Boolean).join(' ');
  const name = p.name ?? street ?? p.city;
  if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const address = [p.name ? street : null, p.district, p.city !== name ? p.city : null, p.state, p.country]
    .filter((x): x is string => !!x && x !== name)
    .join(', ');
  return { id: `${p.osm_type ?? ''}${p.osm_id ?? `${latitude},${longitude}`}`, name, address, coordinate: { latitude, longitude } };
}

const cache = new LruCache<PlaceSuggestion[]>(SEARCH.cacheSize);

export const photonProvider: GeocodingProvider = {
  async search(query, { near, signal, language }) {
    const q = query.trim();
    const params = new URLSearchParams({ q, limit: String(SEARCH.resultLimit) });
    if (language && ['en', 'de', 'fr', 'it'].includes(language)) params.set('lang', language);
    if (near) {
      // Bias, not restrict, results towards the user.
      params.set('lat', near.latitude.toFixed(3));
      params.set('lon', near.longitude.toFixed(3));
    }
    const key = params.toString();
    const hit = cache.get(key);
    if (hit) return hit;

    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), SEARCH.timeoutMs);
    signal?.addEventListener('abort', () => timeout.abort());
    try {
      const res = await fetch(`${PHOTON_BASE_URL}?${key}`, { headers: { 'User-Agent': HTTP_USER_AGENT }, signal: timeout.signal });
      if (!res.ok) throw new Error(res.status === 429 ? 'Search is busy right now. Try again in a moment.' : `Search failed (${res.status}).`);
      const json = (await res.json()) as { features?: PhotonFeature[] };
      const results = (json.features ?? []).map(toSuggestion).filter((s): s is PlaceSuggestion => s != null);
      cache.set(key, results);
      return results;
    } finally {
      clearTimeout(timer);
    }
  },
};
