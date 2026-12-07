import type { TravelMode } from '../alarm/types';
import { distanceM } from '../geo/geo';
import type { LatLng } from '../geo/types';

/**
 * Places the user already has on the phone — saved places, current and past alarms —
 * searchable without a connection. Pure: callers pass the candidates in.
 */
export interface LocalPlace {
  key: string;
  source: 'saved' | 'recent';
  name: string;
  address?: string;
  coordinate: LatLng;
  savedPlaceId?: string;
  radiusM?: number;
  travelMode?: TravelMode;
}

/** Two entries closer than this with the same name are the same place. */
const SAME_PLACE_M = 75;

export const normalizeText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

/** Keeps the first of any duplicates, so callers list the most relevant source first. */
export function dedupePlaces(places: LocalPlace[]): LocalPlace[] {
  const kept: LocalPlace[] = [];
  for (const p of places) {
    const name = normalizeText(p.name);
    const dup = kept.some((k) => normalizeText(k.name) === name && distanceM(k.coordinate, p.coordinate) < SAME_PLACE_M);
    if (!dup) kept.push(p);
  }
  return kept;
}

/** 0 = no match. Every query word must appear; names beat addresses, prefixes beat infixes. */
function score(place: LocalPlace, words: string[]): number {
  const name = normalizeText(place.name);
  const haystack = `${name} ${normalizeText(place.address ?? '')}`;
  let total = 0;
  for (const w of words) {
    if (!haystack.includes(w)) return 0;
    if (name.startsWith(w)) total += 3;
    else if (name.split(/\s+/).some((part) => part.startsWith(w))) total += 2;
    else total += 1;
  }
  return total;
}

export function searchLocalPlaces(places: LocalPlace[], query: string, limit = 6): LocalPlace[] {
  const words = normalizeText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return places.slice(0, limit);
  return places
    .map((p, i) => ({ p, i, s: score(p, words) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.p);
}
