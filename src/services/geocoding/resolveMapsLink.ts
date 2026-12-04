import { HTTP_USER_AGENT } from '../../config/providers';
import { parseLocationInput } from '../../domain/geo/parseLocationInput';
import type { LatLng } from '../../domain/geo/types';

/**
 * Resolves a shared short link (maps.app.goo.gl/…) by following its redirect and
 * parsing the final URL locally. Only the link itself is sent — no user data.
 */
export async function resolveShortMapsLink(url: string): Promise<{ coordinate: LatLng; label?: string } | null> {
  const res = await fetch(url, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': HTTP_USER_AGENT } });
  const candidates = [res.url];
  try {
    // EU consent interstitials wrap the real URL in ?continue=
    const cont = new URL(res.url).searchParams.get('continue');
    if (cont) candidates.unshift(cont);
  } catch {
    // ignore malformed final URL
  }
  for (const c of candidates) {
    const parsed = parseLocationInput(c);
    if (parsed.kind === 'coordinates') return { coordinate: parsed.coordinate, label: parsed.label };
  }
  return null;
}
