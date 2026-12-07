import { useEffect, useMemo, useState } from 'react';
import { SEARCH } from '../../config/constants';
import { parseLocationInput } from '../../domain/geo/parseLocationInput';
import type { LatLng } from '../../domain/geo/types';
import { photonProvider } from '../../services/geocoding/photon';
import { resolveShortMapsLink } from '../../services/geocoding/resolveMapsLink';
import type { PlaceSuggestion } from '../../services/geocoding/types';

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'results'; results: PlaceSuggestion[]; source: 'search' | 'parsed' }
  | { status: 'error'; message: string }
  /** Needs the network, and there is none: callers show on-device places instead. */
  | { status: 'offline' };

const IDLE: SearchState = { status: 'idle' };
const LOADING: SearchState = { status: 'loading' };
const OFFLINE: SearchState = { status: 'offline' };

const coordinateLabel = ({ latitude, longitude }: LatLng) => `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;

/**
 * Turns whatever the user typed or pasted into place suggestions:
 * coordinates and full Google Maps links are parsed offline (derived during render, no
 * state); short links take one redirect; anything else is a debounced, cancellable
 * Photon search (skipped while offline). Async answers are keyed by the query that produced them, so a late
 * response for an old query can never be shown.
 */
export function usePlaceSearch(query: string, near: LatLng | null, online = true): SearchState {
  const text = query.trim();
  const parsed = useMemo(() => parseLocationInput(text), [text]);
  const wantsNetwork = parsed.kind === 'shortLink' || (parsed.kind === 'none' && text.length >= SEARCH.minQueryLength);
  const needsNetwork = wantsNetwork && online;
  const [answer, setAnswer] = useState<{ query: string; state: SearchState } | null>(null);

  useEffect(() => {
    if (!needsNetwork) return;
    const controller = new AbortController();
    const settle = (state: SearchState) => {
      if (!controller.signal.aborted) setAnswer({ query: text, state });
    };
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (parsed.kind === 'shortLink') {
      resolveShortMapsLink(parsed.url)
        .then((r) =>
          settle(
            r
              ? { status: 'results', source: 'parsed', results: [{ id: 'link', name: r.label ?? 'Shared location', address: coordinateLabel(r.coordinate), coordinate: r.coordinate }] }
              : { status: 'error', message: "That link doesn't contain a location. Try opening it in Maps and sharing the place again." },
          ),
        )
        .catch(() => settle({ status: 'error', message: 'Opening short links needs an internet connection.' }));
    } else {
      timer = setTimeout(() => {
        photonProvider
          .search(text, { near, signal: controller.signal })
          .then((results) => settle({ status: 'results', source: 'search', results }))
          .catch((e: unknown) =>
            settle({
              status: 'error',
              message: e instanceof Error && !/abort/i.test(e.message) ? e.message : 'Search needs an internet connection. You can still drop a pin on the map or paste coordinates.',
            }),
          );
      }, SEARCH.debounceMs);
    }
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
    // `near` only biases ranking; don't re-search when the user's position updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, needsNetwork]);

  return useMemo((): SearchState => {
    if (parsed.kind === 'coordinates') {
      return { status: 'results', source: 'parsed', results: [{ id: 'parsed', name: parsed.label ?? 'Dropped pin', address: coordinateLabel(parsed.coordinate), coordinate: parsed.coordinate }] };
    }
    if (wantsNetwork && !online) return OFFLINE;
    if (!needsNetwork) return IDLE;
    return answer?.query === text ? answer.state : LOADING;
  }, [parsed, wantsNetwork, online, needsNetwork, answer, text]);
}
