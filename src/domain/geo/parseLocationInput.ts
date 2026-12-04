import { isValidLatLng } from './geo';
import type { LatLng } from './types';

/**
 * Parses user-pasted destinations without any network access:
 *   "12.9716, 77.5946"  "12.9716 77.5946"  "12°58'17.8\"N 77°35'40.6\"E"
 *   geo:12.97,77.59?q=…   Google Maps URLs in all common shapes.
 * Short links (maps.app.goo.gl, goo.gl/maps) need one redirect — see
 * `isShortMapsLink` and services/geocoding/resolveMapsLink.
 */

export type ParsedLocation =
  | { kind: 'coordinates'; coordinate: LatLng; label?: string }
  | { kind: 'shortLink'; url: string }
  | { kind: 'none' };

const NUM = String.raw`[-+]?\d{1,3}(?:\.\d+)?`;
const PAIR = new RegExp(String.raw`^\s*(${NUM})\s*[,;\s]\s*(${NUM})\s*$`);

export function parseCoordinatePair(text: string): LatLng | null {
  const m = PAIR.exec(text);
  if (!m) return null;
  const p = { latitude: Number(m[1]), longitude: Number(m[2]) };
  return isValidLatLng(p) ? p : null;
}

const DMS = /(\d{1,3})\s*°\s*(\d{1,2})\s*['′]\s*(\d{1,2}(?:\.\d+)?)\s*(?:["″]|'')?\s*([NSEW])/gi;

export function parseDms(text: string): LatLng | null {
  const parts = [...text.matchAll(DMS)];
  if (parts.length !== 2) return null;
  let latitude: number | undefined;
  let longitude: number | undefined;
  for (const [, d, m, s, hemi] of parts) {
    const value = Number(d) + Number(m) / 60 + Number(s) / 3600;
    const h = hemi!.toUpperCase();
    const signed = h === 'S' || h === 'W' ? -value : value;
    if (h === 'N' || h === 'S') latitude = signed;
    else longitude = signed;
  }
  if (latitude === undefined || longitude === undefined) return null;
  const p = { latitude, longitude };
  return isValidLatLng(p) ? p : null;
}

const SHORT_LINK_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];

export function isShortMapsLink(url: URL): boolean {
  return SHORT_LINK_HOSTS.includes(url.hostname) && (url.hostname !== 'goo.gl' || url.pathname.startsWith('/maps'));
}

function isGoogleMapsUrl(url: URL): boolean {
  return /(^|\.)google\.[a-z.]+$/.test(url.hostname) && (url.pathname.startsWith('/maps') || url.hostname.startsWith('maps.'));
}

function decodePlaceName(segment: string): string {
  try {
    return decodeURIComponent(segment.replace(/\+/g, ' ')).trim();
  } catch {
    return segment;
  }
}

/** Extracts coordinates from a full Google Maps URL. Exact place pins win over the viewport. */
export function parseGoogleMapsUrl(url: URL): { coordinate: LatLng; label?: string } | null {
  const href = decodeURIComponent(url.href);
  const label = /\/place\/([^/@]+)/.exec(url.pathname)?.[1];
  const named = label ? decodePlaceName(label) : undefined;

  // 1. Data parameter with the actual pin: !3d<lat>!4d<lng>
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(href);
  if (pin) {
    const p = { latitude: Number(pin[1]), longitude: Number(pin[2]) };
    if (isValidLatLng(p)) return { coordinate: p, label: named };
  }
  // 2. Query parameters that carry coordinates.
  for (const key of ['q', 'query', 'destination', 'daddr', 'll', 'center', 'sll']) {
    const value = url.searchParams.get(key);
    const p = value ? parseCoordinatePair(value.replace(/^loc:/, '')) : null;
    if (p) return { coordinate: p, label: named };
  }
  // 3. Viewport centre in the path: /@<lat>,<lng>,<zoom>z
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.pathname);
  if (at) {
    const p = { latitude: Number(at[1]), longitude: Number(at[2]) };
    if (isValidLatLng(p)) return { coordinate: p, label: named };
  }
  return null;
}

function parseGeoUri(text: string): { coordinate: LatLng; label?: string } | null {
  const m = /^geo:([^?;]+)(?:[;?](.*))?$/i.exec(text.trim());
  if (!m) return null;
  let p = parseCoordinatePair(m[1]!);
  let label: string | undefined;
  const q = m[2] ? new URLSearchParams(m[2]).get('q') : null;
  if (q) {
    // geo:0,0?q=lat,lng(Label)
    const qm = /^([^()]+)(?:\((.*)\))?$/.exec(q);
    const qp = qm?.[1] ? parseCoordinatePair(qm[1]) : null;
    if (qp && (!p || (p.latitude === 0 && p.longitude === 0))) p = qp;
    label = qm?.[2] ? decodePlaceName(qm[2]) : undefined;
  }
  if (!p || (p.latitude === 0 && p.longitude === 0)) return null;
  return { coordinate: p, label };
}

function tryUrl(text: string): URL | null {
  const trimmed = text.trim();
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : /^(maps\.|www\.google|goo\.gl|maps\.app)/i.test(trimmed) ? `https://${trimmed}` : null;
  if (!candidate) return null;
  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

export function parseLocationInput(text: string): ParsedLocation {
  const trimmed = text.trim();
  if (!trimmed) return { kind: 'none' };

  const pair = parseCoordinatePair(trimmed) ?? parseDms(trimmed);
  if (pair) return { kind: 'coordinates', coordinate: pair };

  const geo = parseGeoUri(trimmed);
  if (geo) return { kind: 'coordinates', ...geo };

  // Users often paste "Place name https://maps.app.goo.gl/…" from share sheets.
  const urlText = /(https?:\/\/\S+)/i.exec(trimmed)?.[1] ?? trimmed;
  const url = tryUrl(urlText);
  if (url) {
    if (isShortMapsLink(url)) return { kind: 'shortLink', url: url.href };
    if (isGoogleMapsUrl(url)) {
      const parsed = parseGoogleMapsUrl(url);
      if (parsed) return { kind: 'coordinates', ...parsed };
    }
  }
  return { kind: 'none' };
}
